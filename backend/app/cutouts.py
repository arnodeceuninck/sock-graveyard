"""Making a cut-out sock presentable: free of specks, and hanging from its cuff."""
from typing import Optional

import numpy as np
from PIL import Image
from scipy import ndimage
from skimage import measure

WORKING_SIZE = 320


def _largest(mask: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(mask)
    if count < 2:
        return mask
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    return labels == 1 + int(np.argmax(sizes))


def _small_alpha(cutout: Image.Image) -> np.ndarray:
    scale = WORKING_SIZE / max(cutout.size)
    size = tuple(max(1, round(side * scale)) for side in cutout.size)
    return np.array(cutout.convert("RGBA").getchannel("A").resize(size, Image.Resampling.LANCZOS))


def is_usable(cutout: Image.Image) -> bool:
    """
    Whether the sock itself was cut out. A white sock on a white sheet tends to disappear,
    leaving a ghostly haze or only the print that was on it.
    `cutout` still has the size of the photo.
    """
    alpha = _small_alpha(cutout)
    solid = np.count_nonzero(_largest(alpha > 128))
    haze = np.count_nonzero(alpha > 40)
    return solid >= 0.02 * alpha.size and solid >= 0.7 * haze


def upright_angle(cutout: Image.Image) -> int:
    """
    Degrees to turn a cut-out counterclockwise, so that the sock hangs from its cuff.

    A sock is longer than it is wide, which gives the direction. Which end is the cuff follows from
    the outline: a toe is evenly round, while a cuff has corners.
    """
    mask = ndimage.binary_fill_holes(_largest(_small_alpha(cutout) > 128))
    opened = ndimage.binary_opening(mask, iterations=2)  # loose threads
    mask = np.pad(_largest(opened if opened.any() else mask), 3)
    if np.count_nonzero(mask) < 50:
        return 0

    rows, columns = np.nonzero(mask)
    points = np.c_[columns, rows].astype(float)
    centre = points.mean(axis=0)
    _, axes = np.linalg.eigh(np.cov((points - centre).T))
    axis = axes[:, 1]  # the long one

    outline = max(measure.find_contours(ndimage.gaussian_filter(mask.astype(float), 1.2), 0.5), key=len)[:, ::-1]
    distance = np.r_[0, np.cumsum(np.hypot(*np.diff(outline, axis=0).T))]
    steps = np.linspace(0, distance[-1], 400, endpoint=False)
    outline = np.c_[np.interp(steps, distance, outline[:, 0]), np.interp(steps, distance, outline[:, 1])]

    # How sharply the outline bends at every point
    before, after = outline - np.roll(outline, 10, axis=0), np.roll(outline, -10, axis=0) - outline
    bend = np.arctan2(before[:, 0] * after[:, 1] - before[:, 1] * after[:, 0], (before * after).sum(axis=1))

    along = (outline - centre) @ axis
    reach = 0.25 * (along.max() - along.min())
    if bend[along < along.min() + reach].std() > bend[along > along.max() - reach].std():
        axis = -axis
    # Image rows count downwards
    return round(90 - np.degrees(np.arctan2(-axis[1], axis[0]))) % 360


def _centre_top(image: Image.Image) -> Image.Image:
    """Add some air to one side, so that the highest part of the sock is in the middle, under the peg."""
    top = np.array(image.getchannel("A"))[: max(1, image.height // 25)] > 128
    if not top.any():
        return image
    offset = 2 * np.nonzero(top)[1].mean() - image.width
    air = min(abs(round(offset)), image.width // 4)
    centred = Image.new("RGBA", (image.width + air, image.height))
    centred.paste(image, (air if offset < 0 else 0, 0))
    return centred


def present(cutout: Image.Image, angle: Optional[int], size: int) -> Image.Image:
    """A small, tidy version of a cut-out, turned `angle` degrees counterclockwise."""
    image = cutout.convert("RGBA")
    image.thumbnail((size * 2, size * 2), Image.Resampling.LANCZOS)

    alpha = np.array(image.getchannel("A"))
    main = _largest(alpha > 128)
    if main.any():
        alpha[~ndimage.binary_dilation(main, iterations=4)] = 0
        image.putalpha(Image.fromarray(alpha))

    if angle:
        image = image.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    box = image.getchannel("A").point(lambda value: 255 if value > 16 else 0).getbbox()
    if box:
        image = image.crop(box)
        image = _centre_top(image)
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    return image
