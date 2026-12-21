from collections.abc import Callable
from functools import cache
from pathlib import Path

import numpy as np
import pytest

from shelf.imaging.io import load_image


@cache
def _decode(path: str) -> np.ndarray:
    return load_image(path)


@pytest.fixture
def load_sample(samples_dir: Path) -> Callable[[str], np.ndarray]:
    """Load a sample photo by file name (decoded once per session; returns a copy)."""

    def load(name: str) -> np.ndarray:
        path = samples_dir / name
        if not path.exists():
            pytest.skip(f"sample photo {name} not available")
        return _decode(str(path)).copy()

    return load
