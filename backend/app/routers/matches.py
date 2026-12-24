import os
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models import User, Sock, Match
from app.schemas import MatchCreate, MatchResponse, SuggestedPair
from app.auth import get_current_user
from app.images import delete_sock_images
from app.logging_config import setup_logging, log_with_context
from app.suggestions import forget_rejection, reject_pair, suggest_pairs

router = APIRouter(prefix="/matches", tags=["matches"])
logger = setup_logging(service_name="matches", level="INFO")


@router.get("")
def get_matches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all matches for the current user."""
    from sqlalchemy.orm import joinedload
    
    # Get all matches and eagerly load the sock relationships
    matches = db.query(Match).options(
        joinedload(Match.sock1),
        joinedload(Match.sock2)
    ).filter(Match.user_id == current_user.id).order_by(Match.matched_at.desc()).all()
    
    # Filter to only include matches where both socks belong to current user
    user_matches = []
    for m in matches:
        if m.sock1 and m.sock2 and m.sock1.owner_id == current_user.id and m.sock2.owner_id == current_user.id:
            user_matches.append({
                "id": m.id,
                "user_sequence_id": m.user_sequence_id,
                "sock1_id": m.sock1_id,
                "sock2_id": m.sock2_id,
                "matched_at": m.matched_at.isoformat(),
                "sock1": {
                    "id": m.sock1.id,
                    "user_sequence_id": m.sock1.user_sequence_id,
                    "image_path": os.path.basename(m.sock1.image_path),
                    "is_matched": m.sock1.is_matched,
                    "created_at": m.sock1.created_at.isoformat()
                },
                "sock2": {
                    "id": m.sock2.id,
                    "user_sequence_id": m.sock2.user_sequence_id,
                    "image_path": os.path.basename(m.sock2.image_path),
                    "is_matched": m.sock2.is_matched,
                    "created_at": m.sock2.created_at.isoformat()
                }
            })
    
    return user_matches


@router.get("/suggestions", response_model=List[SuggestedPair])
def get_suggestions(
    limit: int = Query(12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Single socks that probably belong together, most alike first."""
    return [
        {"sock1": first, "sock2": second, "similarity": similarity}
        for first, second, similarity in suggest_pairs(db, current_user, limit)
    ]


@router.post("/suggestions/reject", status_code=status.HTTP_204_NO_CONTENT)
def reject_suggestion(
    pair: MatchCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Say that two socks don't belong together, so that they are not suggested again."""
    socks = db.query(Sock).filter(
        Sock.id.in_([pair.sock1_id, pair.sock2_id]),
        Sock.owner_id == current_user.id
    ).all()
    if len(socks) != 2:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both socks not found"
        )
    reject_pair(db, current_user, *socks)
    db.commit()


@router.get("/{match_id}", response_model=MatchResponse)
def get_match(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get details of a specific match."""
    match = db.query(Match).filter(Match.id == match_id).first()
    
    if not match:
        log_with_context(logger, "warning", "Match not found",
            match_id=match_id,
            user_id=current_user.id,
            event="match_not_found")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found"
        )
    
    # Verify ownership
    if match.sock1.owner_id != current_user.id or match.sock2.owner_id != current_user.id:
        log_with_context(logger, "warning", "Unauthorized match access",
            match_id=match_id,
            user_id=current_user.id,
            event="unauthorized_access")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found"
        )
    
    return match


@router.post("", response_model=MatchResponse, status_code=status.HTTP_201_CREATED)
def create_match(
    match_data: MatchCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create a match between two socks."""
    # Validate both socks exist and belong to the current user
    sock1 = db.query(Sock).filter(Sock.id == match_data.sock1_id).first()
    sock2 = db.query(Sock).filter(Sock.id == match_data.sock2_id).first()
    
    if not sock1 or not sock2:
        log_with_context(logger, "warning", "Match creation failed - sock not found",
            user_id=current_user.id,
            sock1_id=match_data.sock1_id,
            sock2_id=match_data.sock2_id,
            event="match_create_failed",
            reason="sock_not_found")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both socks not found"
        )
    
    if sock1.owner_id != current_user.id or sock2.owner_id != current_user.id:
        log_with_context(logger, "warning", "Match creation failed - unauthorized",
            user_id=current_user.id,
            sock1_id=match_data.sock1_id,
            sock2_id=match_data.sock2_id,
            event="match_create_failed",
            reason="unauthorized")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both socks not found"
        )
    
    # Check if socks are already matched
    if sock1.is_matched or sock2.is_matched:
        log_with_context(logger, "warning", "Match creation failed - sock already matched",
            user_id=current_user.id,
            sock1_id=match_data.sock1_id,
            sock2_id=match_data.sock2_id,
            event="match_create_failed",
            reason="already_matched")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or both socks are already matched"
        )
    
    # Check if the same sock
    if sock1.id == sock2.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot match a sock with itself"
        )
    
    # Get the next sequence ID for this user's matches
    max_sequence = db.query(func.max(Match.user_sequence_id)).filter(
        Match.user_id == current_user.id
    ).scalar()
    next_sequence_id = (max_sequence or 0) + 1
    
    # Create the match
    new_match = Match(
        user_id=current_user.id,
        user_sequence_id=next_sequence_id,
        sock1_id=match_data.sock1_id,
        sock2_id=match_data.sock2_id
    )
    
    # Update both socks as matched
    sock1.is_matched = True
    sock2.is_matched = True
    
    db.add(new_match)
    forget_rejection(db, sock1, sock2)
    db.commit()
    db.refresh(new_match)
    # Ensure relationships are loaded
    _ = new_match.sock1
    _ = new_match.sock2
    
    log_with_context(logger, "info", "Match created successfully",
        user_id=current_user.id,
        match_id=new_match.id,
        sock1_id=match_data.sock1_id,
        sock2_id=match_data.sock2_id,
        event="match_created")
    
    return new_match


@router.delete("/{match_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_match(
    match_id: int,
    decouple: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Delete a match.
    - If decouple=True: Break the match and mark both socks as unmatched (socks remain)
    - If decouple=False: Delete both socks and the match (default)
    """
    match = db.query(Match).filter(Match.id == match_id).first()
    
    if not match:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found"
        )
    
    # Verify ownership
    if match.sock1.owner_id != current_user.id or match.sock2.owner_id != current_user.id:
        log_with_context(logger, "warning", "Unauthorized match deletion",
            match_id=match_id,
            user_id=current_user.id,
            event="unauthorized_delete")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found"
        )
    
    if decouple:
        # Decouple: just break the match and mark socks as unmatched
        match.sock1.is_matched = False
        match.sock2.is_matched = False
        # Otherwise they would be suggested again right away
        reject_pair(db, current_user, match.sock1, match.sock2)
        db.delete(match)
        db.commit()
        log_with_context(logger, "info", "Match decoupled successfully",
            user_id=current_user.id,
            match_id=match_id,
            event="match_decoupled")
    else:
        # Delete both socks and the match
        sock1 = match.sock1
        sock2 = match.sock2
        
        # Delete image files
        for sock in [sock1, sock2]:
            delete_sock_images(sock)
        
        # Delete the match first (due to foreign key constraints)
        db.delete(match)
        # Then delete the socks
        db.delete(sock1)
        db.delete(sock2)
        db.commit()
        log_with_context(logger, "info", "Match and socks deleted successfully",
            user_id=current_user.id,
            match_id=match_id,
            event="match_deleted")
    
    return None
