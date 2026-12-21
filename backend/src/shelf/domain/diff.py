"""Rescan diff: compare what a scan observed with where the library thought copies were.

Two steps:

1. **Assign copies.** Observations are identified at edition or work level, not as a
   specific physical copy. When the library owns several copies of the same book, each
   observation is matched to the copy whose last known position is closest (same
   compartment and similar order first). Identified observations left over are new copies.
2. **Diff each compartment.** The previous and new reading orders are aligned with a
   longest common subsequence (like a text diff), so removing one book does not make
   every book after it look "moved".

Everything here is pure and deterministic; persistence and UI live elsewhere.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Callable, Iterable, Sequence
from enum import StrEnum

from pydantic import BaseModel, Field

from shelf.domain.types import Box

# A book that changed places with a neighbour but hardly moved is noise (a bumped shelf, a
# slightly different camera angle), not a move.
SAME_SPOT_MM = 50.0

# Identity keys look like "edition:OL7353617M", "isbn:9780140030945", "work:OL45883W",
# "local:<uuid>". Stronger kinds identify a specific published form.
_KEY_STRENGTH = {"isbn": 0.0, "edition": 0.0, "local": 0.0, "work": 0.1}


class KnownCopy(BaseModel):
    """A copy the library owns, with its last known position (if any)."""

    copy_id: str
    identity_keys: list[str] = Field(min_length=1)
    compartment_id: str | None = None
    order: int | None = None  # index in that compartment's reading order
    box: Box | None = None


class Observation(BaseModel):
    """One item seen by the scan, in the reading order of its compartment."""

    observation_id: str
    compartment_id: str
    order: int
    identity_keys: list[str] = Field(default_factory=list)  # empty: not identified
    copy_id: str | None = None  # set when matched directly (e.g. same spot, same look)
    box: Box | None = None


class AssignmentKind(StrEnum):
    EXISTING = "existing"  # matched to a copy the library already has
    NEW_COPY = "new_copy"  # identified, but no free copy with that identity
    UNIDENTIFIED = "unidentified"


class Assignment(BaseModel):
    observation_id: str
    kind: AssignmentKind
    copy_id: str | None = None
    another_copy: bool = False  # NEW_COPY of a book the library already owns


class MovedIn(BaseModel):
    copy_id: str
    from_compartment_id: str


class MovedOut(BaseModel):
    copy_id: str
    to_compartment_id: str


class NewItem(BaseModel):
    observation_id: str
    identity_keys: list[str]
    another_copy: bool = False


class CompartmentChanges(BaseModel):
    compartment_id: str
    unchanged: list[str] = Field(default_factory=list)
    moved_within: list[str] = Field(default_factory=list)
    moved_in: list[MovedIn] = Field(default_factory=list)
    moved_out: list[MovedOut] = Field(default_factory=list)
    found: list[str] = Field(default_factory=list)  # known copy, no previous position
    new_items: list[NewItem] = Field(default_factory=list)
    not_seen: list[str] = Field(default_factory=list)
    unidentified: list[str] = Field(default_factory=list)  # observation ids

    @property
    def has_changes(self) -> bool:
        return any(
            (
                self.moved_within,
                self.moved_in,
                self.moved_out,
                self.found,
                self.new_items,
                self.not_seen,
                self.unidentified,
            )
        )

    def summary(self, labels: dict[str, str] | None = None) -> str:
        """E.g. 'A-2-3: 2 new, 1 moved in from A-1-1, 1 not seen, 31 unchanged'."""
        labels = labels or {}
        name = labels.get(self.compartment_id, self.compartment_id)
        parts: list[str] = []
        if self.new_items:
            parts.append(f"{len(self.new_items)} new")
        if self.found:
            parts.append(f"{len(self.found)} found")
        if self.moved_in:
            sources = Counter(m.from_compartment_id for m in self.moved_in)
            if len(sources) == 1:
                (src,) = sources
                parts.append(f"{len(self.moved_in)} moved in from {labels.get(src, src)}")
            else:
                parts.append(f"{len(self.moved_in)} moved in")
        if self.moved_out:
            targets = Counter(m.to_compartment_id for m in self.moved_out)
            if len(targets) == 1:
                (dst,) = targets
                parts.append(f"{len(self.moved_out)} moved to {labels.get(dst, dst)}")
            else:
                parts.append(f"{len(self.moved_out)} moved out")
        if self.moved_within:
            parts.append(f"{len(self.moved_within)} moved within")
        if self.not_seen:
            parts.append(f"{len(self.not_seen)} not seen")
        if self.unidentified:
            parts.append(f"{len(self.unidentified)} need identifying")
        parts.append(f"{len(self.unchanged)} unchanged")
        return f"{name}: " + ", ".join(parts)


class ChangeReport(BaseModel):
    compartments: dict[str, CompartmentChanges]
    assignments: list[Assignment]

    @property
    def has_changes(self) -> bool:
        return any(c.has_changes for c in self.compartments.values())

    def summary(self, labels: dict[str, str] | None = None) -> list[str]:
        return [self.compartments[cid].summary(labels) for cid in sorted(self.compartments)]


# --------------------------------------------------------------------------------------
# Step 1: assign observations to copies
# --------------------------------------------------------------------------------------


_EDITION_LEVEL = {"isbn", "edition"}


def _edition_keys(keys: Iterable[str]) -> set[str]:
    return {k for k in keys if k.split(":", 1)[0] in _EDITION_LEVEL}


def _key_cost(obs_keys: Iterable[str], copy_keys: Iterable[str]) -> float | None:
    """Cost of an identity match, or None when the identities can't be the same copy.

    If both sides know their edition and share none of those keys, they are different
    editions of the work, so a work-level match between them doesn't count.
    """
    obs_keys, copy_keys = set(obs_keys), set(copy_keys)
    shared = obs_keys & copy_keys
    if not shared:
        return None
    obs_ed, copy_ed = _edition_keys(obs_keys), _edition_keys(copy_keys)
    if obs_ed and copy_ed and not (obs_ed & copy_ed):
        return None
    return min(_KEY_STRENGTH.get(k.split(":", 1)[0], 0.2) for k in shared)


def _location_cost(obs: Observation, copy: KnownCopy) -> float:
    if copy.compartment_id is None:
        return 1.5  # known copy without a position (out, lent, never placed)
    if copy.compartment_id != obs.compartment_id:
        return 1.0
    if copy.order is None:
        return 0.2
    return min(abs(copy.order - obs.order), 50) * 0.01


def assign_copies(
    library: Sequence[KnownCopy],
    observations: Sequence[Observation],
    may_match: Callable[[Observation, KnownCopy], bool] | None = None,
) -> list[Assignment]:
    """Match each observation to at most one copy, globally cheapest pairs first."""
    copies = {c.copy_id: c for c in library}
    pairs: list[tuple[float, str, str]] = []
    for obs in observations:
        if obs.copy_id is not None:
            if obs.copy_id not in copies:
                raise ValueError(f"observation {obs.observation_id} names unknown copy")
            pairs.append((-1.0, obs.observation_id, obs.copy_id))
            continue
        for copy in library:
            key_cost = _key_cost(obs.identity_keys, copy.identity_keys)
            if key_cost is None or (may_match and not may_match(obs, copy)):
                continue
            pairs.append((key_cost + _location_cost(obs, copy), obs.observation_id, copy.copy_id))

    pairs.sort()
    used_obs: dict[str, str] = {}
    used_copies: set[str] = set()
    for _cost, obs_id, copy_id in pairs:
        if obs_id in used_obs or copy_id in used_copies:
            continue
        used_obs[obs_id] = copy_id
        used_copies.add(copy_id)

    all_keys = {k for c in library for k in c.identity_keys}
    result: list[Assignment] = []
    for obs in observations:
        if obs.observation_id in used_obs:
            result.append(
                Assignment(
                    observation_id=obs.observation_id,
                    kind=AssignmentKind.EXISTING,
                    copy_id=used_obs[obs.observation_id],
                )
            )
        elif obs.identity_keys:
            result.append(
                Assignment(
                    observation_id=obs.observation_id,
                    kind=AssignmentKind.NEW_COPY,
                    another_copy=bool(set(obs.identity_keys) & all_keys),
                )
            )
        else:
            result.append(
                Assignment(observation_id=obs.observation_id, kind=AssignmentKind.UNIDENTIFIED)
            )
    return result


# --------------------------------------------------------------------------------------
# Step 2: diff compartments
# --------------------------------------------------------------------------------------


def lcs(a: Sequence[str], b: Sequence[str]) -> list[str]:
    """Longest common subsequence of two sequences of distinct ids."""
    n, m = len(a), len(b)
    table = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            if a[i] == b[j]:
                table[i][j] = table[i + 1][j + 1] + 1
            else:
                table[i][j] = max(table[i + 1][j], table[i][j + 1])
    out: list[str] = []
    i = j = 0
    while i < n and j < m:
        if a[i] == b[j]:
            out.append(a[i])
            i += 1
            j += 1
        elif table[i + 1][j] >= table[i][j + 1]:
            i += 1
        else:
            j += 1
    return out


def _same_spot(before: Box | None, now: Box | None) -> bool:
    if before is None or now is None:
        return False
    (ax, ay), (bx, by) = before.center, now.center
    return abs(ax - bx) <= SAME_SPOT_MM and abs(ay - by) <= SAME_SPOT_MM


def diff_scan(
    library: Sequence[KnownCopy],
    observations: Sequence[Observation],
    scope: Iterable[str],
    covered: Callable[[KnownCopy], bool] | None = None,
    first_look: Iterable[str] = (),
) -> ChangeReport:
    """Compare a scan session's observations with the library's last known positions.

    ``scope`` lists the compartments this session covered; compartments that appear in
    observations are added automatically. Copies last seen in a scoped compartment that
    were not observed anywhere in the session are reported as not seen, unless ``covered``
    says the photos didn't show the place where they were.

    ``first_look`` lists compartments nobody has scanned before. A book seen there that we
    also have elsewhere is a second copy, not a move, unless this scan also looked at the
    other place and didn't find it.
    """
    scope_ids = set(scope) | {o.compartment_id for o in observations}
    new_ground = set(first_look)

    def may_match(obs: Observation, copy: KnownCopy) -> bool:
        if obs.compartment_id not in new_ground or copy.compartment_id is None:
            return True
        looked = copy.compartment_id in scope_ids and (covered is None or covered(copy))
        return looked or copy.compartment_id == obs.compartment_id

    assignments = assign_copies(library, observations, may_match)
    by_obs = {a.observation_id: a for a in assignments}
    copies = {c.copy_id: c for c in library}

    observed_where: dict[str, str] = {}  # copy_id -> compartment it was seen in
    observed_box: dict[str, Box | None] = {}
    new_order: dict[str, list[tuple[int, str]]] = {cid: [] for cid in scope_ids}
    changes = {cid: CompartmentChanges(compartment_id=cid) for cid in scope_ids}

    for obs in sorted(observations, key=lambda o: (o.compartment_id, o.order)):
        a = by_obs[obs.observation_id]
        comp = changes[obs.compartment_id]
        if a.kind == AssignmentKind.EXISTING and a.copy_id is not None:
            observed_where[a.copy_id] = obs.compartment_id
            observed_box[a.copy_id] = obs.box
            new_order[obs.compartment_id].append((obs.order, a.copy_id))
        elif a.kind == AssignmentKind.NEW_COPY:
            comp.new_items.append(
                NewItem(
                    observation_id=obs.observation_id,
                    identity_keys=obs.identity_keys,
                    another_copy=a.another_copy,
                )
            )
        else:
            comp.unidentified.append(obs.observation_id)

    for cid in sorted(scope_ids):
        comp = changes[cid]
        prev_seq = [
            c.copy_id
            for c in sorted(
                (c for c in library if c.compartment_id == cid), key=lambda c: c.order or 0
            )
        ]
        new_seq = [copy_id for _order, copy_id in sorted(new_order[cid])]
        common = set(lcs(prev_seq, new_seq))
        prev_set = set(prev_seq)

        for copy_id in new_seq:
            stayed = copy_id in prev_set and _same_spot(copies[copy_id].box, observed_box[copy_id])
            if copy_id in common or stayed:
                comp.unchanged.append(copy_id)
            elif copy_id in prev_set:
                comp.moved_within.append(copy_id)
            else:
                previous = copies[copy_id].compartment_id
                if previous is None:
                    comp.found.append(copy_id)
                else:
                    comp.moved_in.append(MovedIn(copy_id=copy_id, from_compartment_id=previous))

        for copy_id in prev_seq:
            if copy_id in new_seq:
                continue
            seen_in = observed_where.get(copy_id)
            if seen_in is None:
                if covered is None or covered(copies[copy_id]):
                    comp.not_seen.append(copy_id)
            else:
                comp.moved_out.append(MovedOut(copy_id=copy_id, to_compartment_id=seen_in))

    return ChangeReport(compartments=changes, assignments=assignments)
