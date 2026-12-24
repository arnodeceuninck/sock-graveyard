"""Reading, cleaning and removing sock photos."""
import glob
import os
import uuid
import warnings
from io import BytesIO

from PIL import Image, ImageOps

from app.config import get_settings
from app.cutouts import present
from app.logging_config import setup_logging, log_error

settings = get_settings()
logger = setup_logging(service_name="images", level="INFO")

Image.MAX_IMAGE_PIXELS = settings.max_image_pixels
ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP", "GIF", "BMP", "MPO")
MAX_SIDE = 4000


class InvalidImage(ValueError):
    pass


def clean_image(data: bytes) -> tuple[Image.Image, str]:
    """
    Decode an upload and return only its pixels, with the extension to store them under.

    Nothing of the original file survives: no GPS position or other metadata, and no
    script hidden in something that merely claims to be a photo.
    """
    try:
        with warnings.catch_warnings():
            # Pillow only warns up to twice the limit
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            image = Image.open(BytesIO(data), formats=ALLOWED_FORMATS)
            image.load()
            image = ImageOps.exif_transpose(image)
    except Exception as exc:
        raise InvalidImage("not a readable image") from exc

    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    transparent = image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info
    clean = image.convert("RGBA" if transparent else "RGB")
    clean.info = {}
    return clean, ".png" if transparent else ".jpg"


def save_clean(image: Image.Image, path: str) -> None:
    if path.endswith(".png"):
        image.save(path, "PNG")
    else:
        image.save(path, "JPEG", quality=92)


def _thumbnail_path(cutout_path: str, angle: int) -> str:
    return f"{os.path.splitext(cutout_path)[0]}_upright_{angle}.webp"


def cutout_thumbnail(sock) -> str:
    """Path of a small cut-out sock that hangs from its cuff, made the first time it is asked for."""
    angle = sock.cutout_angle or 0
    small = _thumbnail_path(sock.image_no_bg_path, angle)
    if not os.path.exists(small):
        # Written under its own name first, so that nobody is ever served half a file
        partial = f"{small}.{uuid.uuid4().hex}"
        with Image.open(sock.image_no_bg_path) as cutout:
            present(cutout, angle, 480).save(partial, "WEBP", quality=82)
        os.replace(partial, small)
    return small


def delete_cutout_thumbnails(cutout_path: str) -> None:
    for path in glob.glob(f"{glob.escape(os.path.splitext(cutout_path)[0])}_*.webp"):
        os.remove(path)


def delete_sock_images(sock) -> None:
    """Remove every file that belongs to a sock."""
    try:
        for path in (sock.image_path, sock.image_no_bg_path):
            if path and os.path.exists(path):
                os.remove(path)
        if sock.image_no_bg_path:
            delete_cutout_thumbnails(sock.image_no_bg_path)
    except OSError as exc:
        log_error(logger, "Failed to delete image file", exc=exc, sock_id=sock.id, event="image_delete_error")
