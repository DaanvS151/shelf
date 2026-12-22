import io

import cv2
import numpy as np
import pytest
from PIL import Image

from shelf.imaging import io as imio
from shelf.imaging.io import (
    downscale_to_max_side,
    encode_jpeg,
    load_image,
    prepare_for_model,
    resize_to_long_side,
)

EXIF_ORIENTATION = 0x0112


def jpeg_bytes(rgb: np.ndarray, orientation: int | None = None, quality: int = 95) -> bytes:
    im = Image.fromarray(rgb)
    exif = Image.Exif()
    if orientation is not None:
        exif[EXIF_ORIENTATION] = orientation
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=quality, exif=exif.tobytes())
    return buf.getvalue()


def marked_rgb(w: int = 400, h: int = 200) -> np.ndarray:
    """Grey image with a red block in the stored top-left corner."""
    rgb = np.full((h, w, 3), 128, np.uint8)
    rgb[: h // 4, : w // 4] = (255, 0, 0)
    return rgb


def test_load_from_path_and_bytes_agree(samples_dir):
    path = samples_dir / "a-cookbooks.jpg"
    if not path.exists():
        pytest.skip("sample photo not available")
    from_path = load_image(path)
    from_str = load_image(str(path))
    from_bytes = load_image(path.read_bytes())
    assert from_path.dtype == np.uint8
    assert from_path.shape == (1450, 2576, 3)
    assert np.array_equal(from_path, from_bytes)
    assert np.array_equal(from_path, from_str)


def test_load_returns_bgr():
    img = load_image(jpeg_bytes(marked_rgb()))
    b, g, r = img[10, 10]
    assert r > 200 and g < 60 and b < 60


def test_exif_orientation_is_applied():
    # Orientation 6: stored pixels must be turned 90 degrees clockwise for display.
    img = load_image(jpeg_bytes(marked_rgb(400, 200), orientation=6))
    assert img.shape[:2] == (400, 200)  # portrait after transpose
    # Stored top-left corner ends up at the displayed top-right corner.
    assert img[10, 190, 2] > 200 and img[10, 190, 1] < 60
    assert img[10, 10, 2] < 160


def test_exif_orientation_applied_with_max_side():
    img = load_image(jpeg_bytes(marked_rgb(1600, 800), orientation=6), max_side=400)
    assert img.shape[:2] == (400, 200)
    assert img[5, 190, 2] > 200


def test_max_side_downscales_large_jpeg_exactly():
    rgb = np.random.default_rng(0).integers(0, 255, (3000, 4000, 3), dtype=np.uint8)
    img = load_image(jpeg_bytes(rgb, quality=80), max_side=1000)
    assert img.shape[:2] == (750, 1000)


def test_max_side_never_upscales():
    img = load_image(jpeg_bytes(marked_rgb(400, 200)), max_side=4000)
    assert img.shape[:2] == (200, 400)


def test_non_rgb_modes_become_three_channel_bgr():
    for mode in ("L", "RGBA", "P"):
        im = Image.new(mode, (40, 30))
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        img = load_image(buf.getvalue())
        assert img.shape == (30, 40, 3), mode


def test_heic_photos_open_upright():
    """What many phones make unless somebody changed the settings of the camera."""
    exif = Image.Exif()
    exif[EXIF_ORIENTATION] = 6
    buf = io.BytesIO()
    Image.fromarray(marked_rgb(400, 200)).save(buf, format="HEIF", exif=exif.tobytes())
    img = load_image(buf.getvalue(), max_side=300)
    assert img.shape == (300, 150, 3)
    assert img[10, -10, 2] > 200 and img[10, 10, 2] < 160  # the red block, now at the right
    for broken in (buf.getvalue()[:400], buf.getvalue()[:-200], buf.getvalue()[:40]):
        with pytest.raises(ValueError):
            load_image(broken)


def test_oversized_image_is_rejected(monkeypatch):
    monkeypatch.setattr(imio, "MAX_IMAGE_PIXELS", 100 * 100)
    with pytest.raises(ValueError, match="over the limit"):
        load_image(jpeg_bytes(marked_rgb(400, 200)))


def test_encode_jpeg_round_trips_and_validates_quality():
    img = cv2.cvtColor(marked_rgb(), cv2.COLOR_RGB2BGR)
    data = encode_jpeg(img, quality=90)
    assert data[:2] == b"\xff\xd8"
    decoded = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    assert decoded.shape == img.shape
    assert np.abs(decoded.astype(int) - img.astype(int)).mean() < 3
    noisy = np.random.default_rng(1).integers(0, 255, (200, 200, 3), dtype=np.uint8)
    assert len(encode_jpeg(noisy, 30)) < len(encode_jpeg(noisy, 95))
    with pytest.raises(ValueError):
        encode_jpeg(img, quality=0)


def test_prepare_for_model_downsizes_but_never_upsizes():
    big = np.zeros((2000, 3000, 3), np.uint8)
    small = np.zeros((600, 800, 3), np.uint8)
    for img, expected in ((big, (1365, 2048)), (small, (600, 800))):
        data = prepare_for_model(img)
        decoded = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        assert decoded.shape[:2] == expected
    portrait = np.zeros((3000, 1000, 3), np.uint8)
    decoded = cv2.imdecode(
        np.frombuffer(prepare_for_model(portrait, max_side=1500), np.uint8), cv2.IMREAD_COLOR
    )
    assert decoded.shape[:2] == (1500, 500)


def test_resize_helpers():
    img = np.zeros((100, 200, 3), np.uint8)
    assert downscale_to_max_side(img, 400) is img
    assert downscale_to_max_side(img, 50).shape[:2] == (25, 50)
    assert resize_to_long_side(img, 400).shape[:2] == (200, 400)
    assert resize_to_long_side(img, 200) is img
    with pytest.raises(ValueError):
        downscale_to_max_side(img, 0)
