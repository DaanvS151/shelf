"""A book on a shelf that was only seen in the wide photo, when we also have it somewhere else."""

from dataclasses import replace

import pytest

from tests.services.test_scans import LEFT, RIGHT, Rig
from tests.virtual_shelf import VirtualShelf, row

pytestmark = pytest.mark.db

ON_THE_LEFT = row(
    "A-1-1", "Dune / Frank Herbert", "The Hobbit / J. R. R. Tolkien", "Emma / Jane Austen"
)
ON_THE_RIGHT = [
    replace(book, look=f"right {n}")
    for n, book in enumerate(
        row(
            "A-1-2",
            "Lolita / Vladimir Nabokov",
            "Dune / Frank Herbert",
            "Shantaram / G. D. Roberts",
            start=420,
        )
    )
]
REAL = VirtualShelf([*ON_THE_LEFT, *ON_THE_RIGHT])
FROM_AFAR = VirtualShelf(
    [*ON_THE_LEFT, *(replace(b, title=None, author=None) for b in ON_THE_RIGHT)]
)


@pytest.fixture
def rig(database_url, tmp_path):
    rig = Rig(database_url, tmp_path)
    yield rig
    rig.engine.dispose()


@pytest.mark.parametrize("wide_photo_read", [True, False])
async def test_it_is_a_second_copy_and_did_not_move(rig, wide_photo_read):
    await rig.overview(FROM_AFAR, read=wide_photo_read)
    await rig.scan(REAL, LEFT)
    _, report = await rig.scan(REAL, RIGHT)
    assert rig.titles(report, "moved_in") == []
    assert [e["title"] for e in report["entries"] if e.get("again")] == ["Dune"]
    assert "Dune" in rig.shelf_titles("A-1-1") and "Dune" in rig.shelf_titles("A-1-2")
