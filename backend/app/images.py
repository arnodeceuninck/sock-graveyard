"""Reading, cleaning and removing sock photos."""
import os
import warnings
from io import BytesIO

from PIL import Image, ImageOps

from app.config import get_settings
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


def delete_sock_images(sock) -> None:
    """Remove every file that belongs to a sock."""
    for path in (sock.image_path, sock.image_no_bg_path):
        if path and os.path.exists(path):
            try:
                os.remove(path)
            except OSError as exc:
                log_error(logger, "Failed to delete image file", exc=exc, sock_id=sock.id, event="image_delete_error")
