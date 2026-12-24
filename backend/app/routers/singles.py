import os
import uuid
import hashlib
import json
import time
from io import BytesIO
from typing import List
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import and_, func, or_
from PIL import Image
from rembg import new_session, remove
from sklearn.cluster import KMeans
import numpy as np
from app.database import SessionLocal, get_db
from app.models import User, Sock, Match
from app.schemas import SockResponse, SockMatch, MatchCreate, MatchResponse
from app.auth import get_current_user, get_image_user
from app.cutouts import is_usable, upright_angle
from app.images import InvalidImage, clean_image, cutout_thumbnail, delete_cutout_thumbnails, delete_sock_images, save_clean
from app.embedding import get_embedding_service, EmbeddingService
from app.config import get_settings
from app.logging_config import setup_logging, log_with_context, log_error

router = APIRouter(prefix="/singles", tags=["singles"])
settings = get_settings()
logger = setup_logging(service_name="singles", level="INFO")

# Ensure upload directory exists
os.makedirs(settings.upload_dir, exist_ok=True)

# One at a time, so that a pile of uploads can't use up the server's memory
background_removal = ThreadPoolExecutor(max_workers=1)

# Socks belong to one person: never let a proxy or CDN keep a copy
IMAGE_HEADERS = {
    "Cache-Control": "private, max-age=86400, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",  # an upload can never run as a page
}


@lru_cache(maxsize=1)
def background_model():
    # Named, because rembg's default changes between versions. The Dockerfile bakes this one in.
    return new_session("u2net")


def get_own_sock(sock_id: int, user: User, db: Session) -> Sock:
    """Fetch a sock, answering the same for one that doesn't exist and one that is someone else's."""
    sock = db.query(Sock).filter(Sock.id == sock_id, Sock.owner_id == user.id).first()
    if not sock:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sock not found"
        )
    return sock


def extract_color_palette(image: Image.Image, num_colors: int = 5) -> List[str]:
    """
    Extract dominant and distinctive colors from an image with transparent background.
    Captures both common colors and important accent colors.
    Returns a list of hex color codes.
    """
    try:
        # The palette of a small copy is the same, at a fraction of the work
        image = image.copy()
        image.thumbnail((400, 400))
        
        # Convert to RGB if needed (handling RGBA)
        if image.mode == 'RGBA':
            # Only include pixels with significant alpha (not transparent)
            rgba = np.array(image).reshape(-1, 4)
            pixels_array = rgba[rgba[:, 3] > 128][:, :3]
            
            if len(pixels_array) == 0:
                return []
        else:
            # If not RGBA, convert to RGB
            image_rgb = image.convert('RGB')
            pixels_array = np.array(image_rgb).reshape(-1, 3)
        
        # Extract more colors initially to capture accent colors
        initial_colors = min(15, len(pixels_array))
        if len(pixels_array) < initial_colors:
            initial_colors = max(1, len(pixels_array))
        
        kmeans = KMeans(n_clusters=initial_colors, random_state=42, n_init=10)
        kmeans.fit(pixels_array)
        
        # Get the colors with their frequencies
        colors = kmeans.cluster_centers_
        labels = kmeans.labels_
        label_counts = Counter(labels)
        
        def color_distance(c1, c2):
            """Calculate Euclidean distance between two colors."""
            return np.sqrt(np.sum((c1 - c2) ** 2))
        
        def color_saturation(color):
            """Calculate color saturation (how vibrant/distinct it is)."""
            r, g, b = color / 255.0
            max_val = max(r, g, b)
            min_val = min(r, g, b)
            if max_val == 0:
                return 0
            return (max_val - min_val) / max_val
        
        # Create list of colors with metadata
        color_data = []
        for i in range(len(colors)):
            color = colors[i]
            frequency = label_counts[i]
            saturation = color_saturation(color)
            # Score combines frequency and saturation to capture both common and vibrant colors
            # Boost saturation importance to catch accent colors
            score = (frequency ** 0.7) * (1 + saturation * 2)
            color_data.append({
                'color': color,
                'frequency': frequency,
                'saturation': saturation,
                'score': score
            })
        
        # Sort by score (balances frequency and distinctiveness)
        color_data.sort(key=lambda x: x['score'], reverse=True)
        
        # Ensure highly saturated colors (accent colors) are prioritized
        # Separate high saturation colors and prioritize them
        high_sat_colors = [d for d in color_data if d['saturation'] > 0.4]
        low_sat_colors = [d for d in color_data if d['saturation'] <= 0.4]
        
        # Select diverse colors - avoid very similar colors
        selected_colors = []
        min_distance = 30  # Reduced threshold to allow more color variation
        
        # First pass: Add high saturation (vibrant) colors to ensure accent colors are included
        for data in high_sat_colors:
            color = data['color']
            # Check if this color is sufficiently different from already selected colors
            is_distinct = True
            for selected in selected_colors:
                if color_distance(color, selected) < min_distance:
                    is_distinct = False
                    break
            
            if is_distinct:
                selected_colors.append(color)
            
            # Stop if we have enough colors
            if len(selected_colors) >= num_colors:
                break
        
        # Second pass: Fill remaining slots with less saturated (base) colors
        for data in low_sat_colors:
            if len(selected_colors) >= num_colors:
                break
                
            color = data['color']
            # Check if this color is sufficiently different from already selected colors
            is_distinct = True
            for selected in selected_colors:
                if color_distance(color, selected) < min_distance:
                    is_distinct = False
                    break
            
            if is_distinct:
                selected_colors.append(color)
        
        # Convert to hex codes
        hex_colors = []
        for color in selected_colors:
            r, g, b = (int(c) for c in color)
            hex_color = f"#{r:02x}{g:02x}{b:02x}"
            hex_colors.append(hex_color)
        
        return hex_colors
    except Exception as e:
        log_error(logger, "Failed to extract color palette", exc=e, event="palette_error")
        return []


def process_background_removal(sock_id: int):
    """Cut a sock out of its photo, find out which way up it goes and pick its colours."""
    start_time = time.time()
    db = SessionLocal()
    try:
        sock = db.query(Sock).filter(Sock.id == sock_id).first()
        if not sock:
            return
        
        if sock.image_no_bg_path and os.path.exists(sock.image_no_bg_path):
            cutout = Image.open(sock.image_no_bg_path).convert("RGBA")
        else:
            with Image.open(sock.image_path) as photo:
                cutout = remove(photo.convert("RGB"), session=background_model())
        
        if is_usable(cutout):
            if not sock.image_no_bg_path:
                cutout = cutout.crop(cutout.getbbox())
                path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}_no_bg.png")
                cutout.save(path, "PNG")
                sock.image_no_bg_path = path
            sock.cutout_angle = upright_angle(cutout)
            sock.color_palette = json.dumps(extract_color_palette(cutout, num_colors=5))
        else:
            # The photo says more than what is left of the sock
            sock.image_no_bg_path = None
            sock.color_palette = "[]"
        db.commit()
        
        duration_ms = (time.time() - start_time) * 1000
        log_with_context(logger, "info", "Background removal completed", 
            sock_id=sock_id, 
            has_cutout=sock.image_no_bg_path is not None,
            duration_ms=round(duration_ms, 2),
            event="background_removal_success")
    except Exception as e:
        duration_ms = (time.time() - start_time) * 1000
        log_error(logger, "Background removal failed", exc=e, 
            sock_id=sock_id, 
            duration_ms=round(duration_ms, 2),
            event="background_removal_error")
    finally:
        db.close()


def finish_unprocessed_socks():
    """
    Pick up socks from before a feature existed, or that were interrupted by a restart.
    
    Not done when the app starts: Swarm restarts an app that is slow to answer, which would start the
    same heavy work again, next to the previous attempt. Run it by hand with `python -m app.finish_socks`.
    """
    db = SessionLocal()
    try:
        unfinished = db.query(Sock.id).filter(or_(
            Sock.color_palette.is_(None),
            and_(Sock.image_no_bg_path.isnot(None), Sock.cutout_angle.is_(None))
        )).order_by(Sock.id).all()
    finally:
        db.close()
    for (sock_id,) in unfinished:
        process_background_removal(sock_id)


def sock_response(sock: Sock) -> dict:
    return {
        "id": sock.id,
        "user_sequence_id": sock.user_sequence_id,
        "image_path": os.path.basename(sock.image_path),
        "is_matched": sock.is_matched,
        "created_at": sock.created_at,
        "color_palette": sock.color_palette,
        "is_processing_complete": sock.color_palette is not None,
        "has_cutout": sock.image_no_bg_path is not None,
        "cutout_angle": sock.cutout_angle,
    }


@router.post("/upload", response_model=SockResponse, status_code=status.HTTP_201_CREATED)
def upload_sock(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    embedding_service: EmbeddingService = Depends(get_embedding_service)
):
    """Upload a sock image and create its embedding."""
    start_time = time.time()
    log_with_context(logger, "info", "Sock upload started", 
        user_id=current_user.id, 
        event="upload_started")
    
    # Validate file type
    if not file.content_type or not file.content_type.startswith("image/"):
        log_with_context(logger, "warning", "Invalid file type", 
            user_id=current_user.id, 
            content_type=file.content_type,
            event="upload_failed", 
            reason="invalid_type")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be an image"
        )
    
    if db.query(func.count(Sock.id)).filter(Sock.owner_id == current_user.id).scalar() >= settings.max_socks_per_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Your graveyard is full. Remove some socks first."
        )
    
    content = file.file.read(settings.max_upload_bytes + 1)
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="That photo is too large. The limit is 20 MB."
        )
    
    try:
        image, extension = clean_image(content)
    except InvalidImage:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="That file could not be read as a photo. Use a JPEG, PNG or WebP image."
        )
    
    file_path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}{extension}")
    
    # Create embedding
    try:
        save_clean(image, file_path)
        # From the original bytes, so that new socks stay comparable with the ones already buried
        embedding_bytes = embedding_service.create_embedding(BytesIO(content))
    except Exception as e:
        # Clean up file if embedding fails
        if os.path.exists(file_path):
            os.remove(file_path)
        log_error(logger, "Embedding creation failed", exc=e, 
            user_id=current_user.id, 
            event="embedding_error")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process this photo"
        )
    
    # Get the next sequence ID for this user
    max_sequence = db.query(func.max(Sock.user_sequence_id)).filter(
        Sock.owner_id == current_user.id
    ).scalar()
    next_sequence_id = (max_sequence or 0) + 1
    
    # Create sock record (without background-removed image initially)
    new_sock = Sock(
        owner_id=current_user.id,
        user_sequence_id=next_sequence_id,
        image_path=file_path,
        image_no_bg_path=None,  # Will be updated by background task
        embedding=embedding_bytes
    )
    
    db.add(new_sock)
    db.commit()
    db.refresh(new_sock)
    
    # Continues after the response
    background_removal.submit(
        process_background_removal,
        new_sock.id
    )
    
    duration_ms = (time.time() - start_time) * 1000
    log_with_context(logger, "info", "Sock upload successful", 
        user_id=current_user.id, 
        sock_id=new_sock.id,
        user_sequence_id=next_sequence_id,
        duration_ms=round(duration_ms, 2),
        event="upload_success")
    
    return sock_response(new_sock)


@router.get("/list", response_model=List[SockResponse])
def list_unmatched_socks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List all unmatched socks for the current user."""
    socks = db.query(Sock).filter(
        Sock.owner_id == current_user.id,
        Sock.is_matched == False
    ).order_by(Sock.created_at.desc()).all()
    
    return [sock_response(sock) for sock in socks]


@router.get("/{sock_id}", response_model=SockResponse)
def get_sock(
    sock_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get details of a specific sock."""
    sock = get_own_sock(sock_id, current_user, db)
    
    return sock_response(sock)


@router.get("/{sock_id}/image")
def get_sock_image(
    sock_id: int,
    current_user: User = Depends(get_image_user),
    thumbnail: bool = Query(False, description="Return a thumbnail version (max 600px)"),
    quality: int = Query(85, ge=50, le=100, description="JPEG quality (50-100)"),
    db: Session = Depends(get_db)
):
    """Get the image file for a specific sock. Supports token via query param for web or Authorization header."""
    sock = get_own_sock(sock_id, current_user, db)
    
    # Check if file exists
    if not os.path.exists(sock.image_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found"
        )
    
    # Generate ETag based on file modification time and parameters
    file_mtime = os.path.getmtime(sock.image_path)
    etag_base = f"{sock_id}-{file_mtime}-{thumbnail}-{quality}"
    etag = hashlib.md5(etag_base.encode()).hexdigest()
    
    # If thumbnail or quality adjustment requested, process image
    if thumbnail or quality < 100:
        try:
            with Image.open(sock.image_path) as img:
                # Convert to RGB if needed (for JPEG compatibility)
                if img.mode in ('RGBA', 'LA', 'P'):
                    rgb_img = Image.new('RGB', img.size, (255, 255, 255))
                    if img.mode == 'P':
                        img = img.convert('RGBA')
                    rgb_img.paste(img, mask=img.split()[-1] if img.mode in ('RGBA', 'LA') else None)
                    img = rgb_img
                
                # Resize for thumbnail
                if thumbnail:
                    img.thumbnail((600, 600), Image.Resampling.LANCZOS)
                
                # Save to bytes with quality setting
                output = BytesIO()
                img.save(output, format='JPEG', quality=quality, optimize=True)
                output.seek(0)
                
                return Response(
                    content=output.read(),
                    media_type="image/jpeg",
                    headers={
                        **IMAGE_HEADERS,
                        "ETag": etag,
                    }
                )
        except Exception as e:
            log_error(logger, "Failed to resize image", exc=e, sock_id=sock_id, event="image_resize_error")
    
    # Return original file with cache headers
    return FileResponse(
        sock.image_path,
        headers={
            **IMAGE_HEADERS,
            "ETag": etag,
        }
    )


@router.get("/{sock_id}/image-no-bg")
def get_sock_image_no_bg(
    sock_id: int,
    request: Request,
    thumbnail: bool = Query(False, description="Return a small version (max 480px)"),
    current_user: User = Depends(get_image_user),
    db: Session = Depends(get_db)
):
    """Get the background-removed image file for a specific sock. Supports token via query param for web or Authorization header."""
    sock = get_own_sock(sock_id, current_user, db)
    
    # Check if background-removed file exists
    if not sock.image_no_bg_path or not os.path.exists(sock.image_no_bg_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Background-removed image file not found"
        )
    
    path = cutout_thumbnail(sock) if thumbnail else sock.image_no_bg_path
    
    # A sock can be turned, so browsers have to ask whether their copy is still right
    etag = f'"{hashlib.md5(f"{os.path.basename(path)}-{os.path.getmtime(path)}".encode()).hexdigest()}"'
    headers = {**IMAGE_HEADERS, "Cache-Control": "private, no-cache", "ETag": etag}
    if etag in request.headers.get("if-none-match", ""):
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    return FileResponse(path, headers=headers)


@router.post("/{sock_id}/turn", response_model=SockResponse)
def turn_sock(
    sock_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Turn a cut-out sock a quarter clockwise, for when the app got it wrong."""
    sock = get_own_sock(sock_id, current_user, db)
    if not sock.image_no_bg_path:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This sock has no cut-out to turn"
        )
    delete_cutout_thumbnails(sock.image_no_bg_path)
    sock.cutout_angle = ((sock.cutout_angle or 0) - 90) % 360
    db.commit()
    return sock_response(sock)


@router.get("/{sock_id}/search", response_model=List[SockMatch])
def search_by_sock_id(
    sock_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    limit: int = Query(10, ge=1, le=50)
):
    """Search for similar socks using an existing sock's embedding."""
    start_time = time.time()
    # Get the source sock
    sock = get_own_sock(sock_id, current_user, db)
    
    # Get the embedding
    query_embedding = embedding_service.embedding_from_bytes(sock.embedding)
    
    # Get all unmatched socks from the current user (excluding this one)
    socks = db.query(Sock).filter(
        Sock.owner_id == current_user.id,
        Sock.is_matched == False,
        Sock.id != sock_id
    ).all()
    
    # Calculate similarities
    matches = []
    for other_sock in socks:
        sock_embedding = embedding_service.embedding_from_bytes(other_sock.embedding)
        similarity = embedding_service.calculate_similarity(query_embedding, sock_embedding)
        matches.append(SockMatch(sock_id=other_sock.id, similarity=similarity))
    
    # Sort by similarity (highest first) and limit results
    matches.sort(key=lambda x: x.similarity, reverse=True)
    
    duration_ms = (time.time() - start_time) * 1000
    log_with_context(logger, "info", "Similarity search completed",
        sock_id=sock_id,
        user_id=current_user.id,
        candidates_checked=len(socks),
        matches_found=len(matches[:limit]),
        duration_ms=round(duration_ms, 2),
        event="similarity_search")
    
    return matches[:limit]


@router.delete("/{sock_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_sock(
    sock_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a sock and its image file."""
    sock = get_own_sock(sock_id, current_user, db)
    
    # Check if sock is matched
    if sock.is_matched:
        log_with_context(logger, "warning", "Attempt to delete matched sock",
            sock_id=sock_id,
            user_id=current_user.id,
            event="delete_matched_sock")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete a matched sock. Delete the match first."
        )
    
    delete_sock_images(sock)
    
    # Delete the sock from database
    db.delete(sock)
    db.commit()
    
    log_with_context(logger, "info", "Sock deleted successfully",
        sock_id=sock_id,
        user_id=current_user.id,
        event="sock_deleted")
    
    return None
