"""Image utilities for shelf photos: loading, quality checks, crops, tiles, rectification.

Images are numpy ``uint8`` arrays in OpenCV BGR order; boxes are
:class:`shelf.domain.types.Box` in pixel coordinates of the image they refer to.
"""

from shelf.imaging.crops import (
    Tile,
    crop_bounds,
    crop_box,
    make_tiles,
    reading_variants,
    rotate_to_horizontal,
)
from shelf.imaging.io import encode_jpeg, load_image, photo_size, prepare_for_model
from shelf.imaging.quality import QualityIssue, QualityReport, Verdict, assess_quality
from shelf.imaging.rectify import (
    Rectified,
    map_box_through_homography,
    map_points,
    order_corners,
    rectify_quad,
)

__all__ = [
    "QualityIssue",
    "QualityReport",
    "Rectified",
    "Tile",
    "Verdict",
    "assess_quality",
    "crop_bounds",
    "crop_box",
    "encode_jpeg",
    "load_image",
    "make_tiles",
    "map_box_through_homography",
    "map_points",
    "order_corners",
    "photo_size",
    "prepare_for_model",
    "reading_variants",
    "rectify_quad",
    "rotate_to_horizontal",
]
