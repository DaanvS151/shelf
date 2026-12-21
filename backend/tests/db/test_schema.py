import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from shelf.db.models import (
    Compartment,
    Copy,
    CopyStatus,
    Edition,
    EditionContent,
    EventKind,
    Library,
    LocationEvent,
    Origin,
    Placement,
    Room,
    Unit,
    UnitKind,
    Work,
)
from shelf.db.queries import known_copies
from shelf.domain.diff import Observation, diff_scan
from shelf.domain.types import Orientation

pytestmark = pytest.mark.db


def make_library(session):
    lib = Library(name="Home")
    session.add(lib)
    session.flush()
    room = Room(library_id=lib.id, name="Blue room")
    session.add(room)
    session.flush()
    unit = Unit(
        library_id=lib.id,
        room_id=room.id,
        label="A",
        name="Black cubby wall",
        kind=UnitKind.BOOKCASE,
    )
    unit.compartments = [
        Compartment(label="A-2-3", polygon=[[0, 0], [800, 0], [800, 300], [0, 300]]),
        Compartment(label="A-2-4", polygon=[[0, 300], [800, 300], [800, 600], [0, 600]]),
    ]
    session.add(unit)
    session.flush()
    return lib, unit


def test_copy_needs_an_identity(session):
    lib, _ = make_library(session)
    session.add(Copy(library_id=lib.id))
    with pytest.raises(IntegrityError):
        session.flush()


def test_omnibus_edition_holds_several_works(session):
    hugo = Work(title="Les Misérables", origin=Origin.OPENLIBRARY)
    dante = Work(title="The Divine Comedy", origin=Origin.OPENLIBRARY)
    session.add_all([hugo, dante])
    session.flush()
    grolier = Edition(title="Grolier Classics", origin=Origin.MODEL)
    session.add(grolier)
    session.flush()
    session.add_all(
        [
            EditionContent(edition_id=grolier.id, work_id=hugo.id, position=0),
            EditionContent(edition_id=grolier.id, work_id=dante.id, position=1),
        ]
    )
    session.flush()
    rows = session.scalars(
        select(Work.title)
        .join(EditionContent, EditionContent.work_id == Work.id)
        .where(EditionContent.edition_id == grolier.id)
        .order_by(EditionContent.position)
    ).all()
    assert rows == ["Les Misérables", "The Divine Comedy"]


def test_known_copies_feed_the_diff_engine(session):
    lib, unit = make_library(session)
    a23, a24 = unit.compartments
    work = Work(title="Uncle Tom's Cabin", origin=Origin.OPENLIBRARY)
    session.add(work)
    session.flush()
    rd = Edition(
        work_id=work.id,
        title="Uncle Tom's Cabin",
        publisher="Reader's Digest",
        origin=Origin.OPENLIBRARY,
    )
    coronet = Edition(
        work_id=work.id,
        title="Uncle Tom's Cabin",
        publisher="Coronet",
        isbn13="9780340000000",
        origin=Origin.OPENLIBRARY,
    )
    session.add_all([rd, coronet])
    session.flush()
    c_rd = Copy(library_id=lib.id, edition_id=rd.id)
    c_cor = Copy(library_id=lib.id, edition_id=coronet.id)
    c_lent = Copy(library_id=lib.id, work_id=work.id, status=CopyStatus.LENT)
    session.add_all([c_rd, c_cor, c_lent])
    session.flush()
    session.add_all(
        [
            Placement(
                library_id=lib.id,
                copy_id=c_rd.id,
                compartment_id=a23.id,
                orientation=Orientation.FLAT,
                reading_order=4,
                box={"x0": 10, "y0": 120, "x1": 300, "y1": 150},
            ),
            Placement(
                library_id=lib.id,
                copy_id=c_cor.id,
                compartment_id=a24.id,
                orientation=Orientation.FLAT,
                reading_order=9,
            ),
            LocationEvent(
                library_id=lib.id, copy_id=c_rd.id, kind=EventKind.PLACED, compartment_id=a23.id
            ),
        ]
    )
    session.flush()

    copies = {c.copy_id: c for c in known_copies(session, lib.id)}
    assert len(copies) == 3
    assert copies[str(c_cor.id)].identity_keys == [
        f"edition:{coronet.id}",
        "isbn:9780340000000",
        f"work:{work.id}",
    ]
    assert copies[str(c_lent.id)].compartment_id is None

    # The Reader's Digest copy is seen in A-2-4 now; the Coronet copy stayed.
    observations = [
        Observation(
            observation_id="o1",
            compartment_id=str(a24.id),
            order=9,
            identity_keys=["isbn:9780340000000", f"work:{work.id}"],
        ),
        Observation(
            observation_id="o2",
            compartment_id=str(a24.id),
            order=10,
            identity_keys=[f"work:{work.id}"],
        ),
    ]
    report = diff_scan(list(copies.values()), observations, scope=[str(a23.id), str(a24.id)])
    a24_changes = report.compartments[str(a24.id)]
    assert a24_changes.unchanged == [str(c_cor.id)]
    assert [m.copy_id for m in a24_changes.moved_in] == [str(c_rd.id)]
