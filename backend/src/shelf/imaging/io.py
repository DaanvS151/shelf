"""Image loading, resizing and JPEG encoding.

All images in the imaging package are numpy arrays in OpenCV's BGR channel order
(``uint8``, shape ``(h, w, 3)``) unless a function says otherwise.
"""

from __future__ import annotations

import io
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import ExifTags, Image, ImageOps

ImageSource = str | Path | bytes | bytearray | memoryview

# Upper bound on decoded pixels. Pillow's default guard (89 MP warning, 179 MP error)
# would reject the 200 MP mode of some phones, so we raise Pillow's process-wide limit
# (raising only, never lowering) and enforce this one ourselves before decoding.
MAX_IMAGE_PIXELS = 260_000_000
Image.MAX_IMAGE_PIXELS = max(Image.MAX_IMAGE_PIXELS or 0, MAX_IMAGE_PIXELS)
# Only a JPEG can be read at a smaller size straight away. Anything else takes three bytes a pixel
# first, a few times over, and a file of some kilobytes can hold a very large even surface.
MAX_UNSCALED_PIXELS = 100_000_000

# What cameras, phones and cover sites make. Pillow opens many more kinds, some with the help of
# other programs; a photo is never one of those.
FORMATS = ("JPEG", "PNG", "WEBP", "GIF", "BMP", "TIFF", "AVIF")

DEFAULT_JPEG_QUALITY = 90
MODEL_MAX_SIDE = 2048


def load_image(source: ImageSource, *, max_side: int | None = None) -> np.ndarray:
    """Decode an image file or bytes into a BGR ``uint8`` array, upright.

    EXIF orientation is applied (phones store portrait shots as rotated landscape
    pixels plus an orientation tag), so the result is the image as the user saw it.

    Args:
        source: A filesystem path or the encoded file bytes.
        max_side: If given, the result is downscaled so its longer side is at most
            this many pixels. For JPEGs this uses DCT-domain decoding at 1/2, 1/4 or
            1/8 scale first, which is much faster than decoding a 50 MP photo fully.

    Raises:
        ValueError: If it is no picture we can open, or one that is far too large.
    """
    try:
        with _open(source) as im:
            _check_size(im)
            if max_side is not None:
                _draft_for(im, max_side)
            upright = ImageOps.exif_transpose(im)
            rgb = _to_rgb_array(upright)
    except FileNotFoundError:
        raise
    except (OSError, SyntaxError) as exc:  # no picture, cut off, or a kind we can't read
        raise ValueError("This picture can't be opened") from exc
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    return bgr if max_side is None else downscale_to_max_side(bgr, max_side)


def downscale_to_max_side(img: np.ndarray, max_side: int) -> np.ndarray:
    """Shrink ``img`` so its longer side is at most ``max_side``; never upsizes.

    Returns the input array itself when it is already small enough.
    """
    if max_side <= 0:
        raise ValueError(f"max_side must be positive, got {max_side}")
    h, w = img.shape[:2]
    scale = max_side / max(h, w)
    if scale >= 1.0:
        return img
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    return cv2.resize(img, size, interpolation=cv2.INTER_AREA)


def resize_to_long_side(img: np.ndarray, long_side: int) -> np.ndarray:
    """Resize ``img`` so its longer side is exactly ``long_side`` (up or down)."""
    h, w = img.shape[:2]
    scale = long_side / max(h, w)
    if scale == 1.0:
        return img
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LINEAR
    return cv2.resize(img, size, interpolation=interp)


def encode_jpeg(img: np.ndarray, quality: int = DEFAULT_JPEG_QUALITY) -> bytes:
    """Encode a BGR (or greyscale) ``uint8`` image as baseline JPEG bytes."""
    if not 1 <= quality <= 100:
        raise ValueError(f"JPEG quality must be in 1..100, got {quality}")
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
    if not ok:
        raise ValueError("JPEG encoding failed")
    return buf.tobytes()


def prepare_for_model(
    img: np.ndarray, max_side: int = MODEL_MAX_SIDE, quality: int = DEFAULT_JPEG_QUALITY
) -> bytes:
    """Downsize (never upsize) to ``max_side`` and JPEG-encode for a vision model."""
    return encode_jpeg(downscale_to_max_side(img, max_side), quality)


def _open(source: ImageSource) -> Image.Image:
    """Open lazily: only the header is read until pixels are needed."""
    fp: Path | io.BytesIO = (
        Path(source) if isinstance(source, str | Path) else io.BytesIO(bytes(source))
    )
    try:
        return Image.open(fp, formats=FORMATS)
    except Image.DecompressionBombError as exc:
        raise ValueError(str(exc)) from exc


def photo_size(data: bytes) -> tuple[int, int]:
    """Width and height of a photo as people see it, from its first bytes only."""
    try:
        with _open(data) as im:
            _check_size(im)
            turned = im.getexif().get(ExifTags.Base.Orientation, 1) >= 5
            return im.size[::-1] if turned else im.size
    except (OSError, SyntaxError) as exc:
        raise ValueError("This picture can't be opened") from exc


def _check_size(im: Image.Image) -> None:
    w, h = im.size
    if w * h > (MAX_IMAGE_PIXELS if im.format in ("JPEG", "MPO") else MAX_UNSCALED_PIXELS):
        raise ValueError(f"image is {w}x{h} ({w * h / 1e6:.0f} MP), over the limit")


def _draft_for(im: Image.Image, max_side: int) -> None:
    """Ask the JPEG decoder for the smallest DCT scale still >= the target size."""
    w, h = im.size
    scale = max_side / max(w, h)
    if scale < 1.0:
        im.draft("RGB", (math.ceil(w * scale), math.ceil(h * scale)))


def _to_rgb_array(im: Image.Image) -> np.ndarray:
    if im.mode != "RGB":
        im = im.convert("RGB")
    return np.asarray(im, dtype=np.uint8)
