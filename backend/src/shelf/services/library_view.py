"""Answers about the library, for the voice assistant and for other programs over MCP.

Works on the same snapshot the app has, so everybody gives the same answers.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from rapidfuzz import fuzz

from shelf.metadata.text import fold

_STATUS = {
    "on_shelf": "on the shelf",
    "out": "taken off the shelf, somewhere in the house",
    "lent": "lent out",
    "missing": "not seen at the last scan",
}


class LibraryView:
    def __init__(self, snapshot: dict[str, Any], user_id: str | None = None) -> None:
        self.snapshot = snapshot
        self.user_id = user_id or snapshot.get("me")
        self.works = {w["id"]: w for w in snapshot["works"]}
        self.authors = {a["id"]: a for a in snapshot["authors"]}
        self.copies: dict[str, list[dict[str, Any]]] = defaultdict(list)
        self.inside: dict[str, list[dict[str, Any]]] = defaultdict(list)  # work -> omnibus copies
        for copy in snapshot["copies"]:
            self.copies[copy["work"]].append(copy)
            for work in copy.get("contents", []):
                self.inside[work].append(copy)
        self.items = {i["copy"]: i for i in snapshot["items"] if i.get("copy")}
        self.series_of: dict[str, list[tuple[dict[str, Any], dict[str, Any]]]] = defaultdict(list)
        for series in snapshot["series"]:
            for volume in series["volumes"]:
                if volume.get("work"):
                    self.series_of[volume["work"]].append((series, volume))
        self.states = {
            s["work"]: s for s in snapshot.get("states", []) if s["user"] == self.user_id
        }
        self._text = {w: self._searchable(work) for w, work in self.works.items()}

    # -------------------------------------------------------------------- questions

    def search(self, text: str, limit: int = 8) -> list[dict[str, Any]]:
        """Books matching a title, author, series, topic, or any mix of them."""
        wanted = fold(text)
        if not wanted:
            return []
        scored = [
            (score, work_id)
            for work_id, fields in self._text.items()
            if (score := self._score(wanted, fields)) >= 62
        ]
        scored.sort(key=lambda s: (-s[0], self.works[s[1]]["title"]))
        return [self.card(work_id) for _, work_id in scored[:limit]]

    def card(self, work_id: str) -> dict[str, Any]:
        """The essentials of one book, including where every copy is."""
        work = self.works[work_id]
        card: dict[str, Any] = {
            "id": work_id,
            "title": work["title"],
            "authors": self.author_names(work_id),
            "copies": [self.copy_line(c) for c in self.copies.get(work_id, [])],
        }
        if work.get("year"):
            card["first_published"] = work["year"]
        inside = [
            f"inside {self.works[c['work']]['title']}: {self.copy_line(c)}"
            for c in self.inside.get(work_id, [])
        ]
        if inside:
            card["also_in"] = inside
        if not card["copies"] and not inside:
            card["note"] = "not owned (on the wish list)"
        series = [
            f"{s['name']} {v.get('position') or ''}".strip() for s, v in self._series(work_id)
        ]
        if series:
            card["series"] = series
        state = self.states.get(work_id)
        if state:
            card["reader"] = {k: state[k] for k in ("status", "rating", "notes") if state.get(k)}
        return card

    def details(self, work_id: str) -> dict[str, Any] | None:
        """Everything known about one book."""
        work = self.works.get(work_id)
        if work is None:
            return None
        card = self.card(work_id)
        about = work.get("about")
        if about:
            card["about"] = about[:1800]
            if work.get("aboutBy") == "model":
                card["about_note"] = "written by AI, not from a catalogue"
        card["subjects"] = work.get("subjects", [])
        card["author_notes"] = [
            {k: a[k] for k in ("name", "born", "died", "bio") if a.get(k)}
            for a in (self.authors[i] for i in work.get("authors", []))
            if a.get("bio") or a.get("born")
        ]
        for note in card["author_notes"]:
            if "bio" in note:
                note["bio"] = note["bio"][:900]
        editions = [
            {k: c[k] for k in ("publisher", "set", "volume", "isbn", "notes") if c.get(k)}
            for c in self.copies.get(work_id, [])
        ]
        card["editions"] = [e for e in editions if e]
        contents = [
            self.works[w]["title"]
            for c in self.copies.get(work_id, [])
            for w in c.get("contents", [])
        ]
        if contents:
            card["contains"] = contents
        return card

    def series(self, name: str | None = None) -> list[dict[str, Any]]:
        """Series in the house: which volumes are here and which are missing."""
        wanted = fold(name) if name else None
        out = []
        for series in self.snapshot["series"]:
            if wanted and fuzz.partial_token_set_ratio(wanted, fold(series["name"])) < 85:
                continue
            main = [v for v in series["volumes"] if not v.get("extra")]
            missing = [v for v in main if not self._owned(v.get("work"))]
            out.append(
                {
                    "series": series["name"],
                    "have": [_volume(v) for v in main if self._owned(v.get("work"))],
                    "missing": [_volume(v) for v in missing],
                }
            )
        return out

    def on_loan(self) -> list[dict[str, Any]]:
        return [
            {"title": self.works[c["work"]]["title"], **c["loan"]}
            for c in self.snapshot["copies"]
            if c.get("loan")
        ]

    def places(self) -> list[dict[str, Any]]:
        """Rooms and bookcases with how many books each holds."""
        count: dict[str, int] = defaultdict(int)
        for item in self.snapshot["items"]:
            if item["kind"] == "book":
                count[item["shelf"]] += 1
        rooms = {r["id"]: r["name"] for r in self.snapshot["rooms"]}
        return [
            {
                "room": rooms[u["room"]],
                "bookcase": u["name"],
                "books": sum(count[c["id"]] for c in u.get("compartments", [])),
            }
            for u in self.snapshot["units"]
        ]

    def overview(self) -> dict[str, Any]:
        copies = self.snapshot["copies"]
        authors: dict[str, int] = defaultdict(int)
        for copy in copies:
            for name in self.author_names(copy["work"])[:1]:
                authors[name] += 1
        unknown = sum(
            1 for i in self.snapshot["items"] if i["kind"] == "book" and not i.get("copy")
        )
        return {
            "books": len(copies),
            "not_identified_yet": unknown,
            "places": self.places(),
            "most_books_by": sorted(authors.items(), key=lambda a: -a[1])[:8],
            "lent_out": len(self.on_loan()),
        }

    # ---------------------------------------------------------------------- helpers

    def author_names(self, work_id: str) -> list[str]:
        return [self.authors[a]["name"] for a in self.works[work_id].get("authors", [])]

    def copy_line(self, copy: dict[str, Any]) -> str:
        """One copy in words: status and place."""
        item = self.items.get(copy["id"])
        status = _STATUS.get(copy["status"], copy["status"])
        if copy.get("loan"):
            status = f"lent to {copy['loan']['to']} since {copy['loan']['since']}"
        if item is None:
            return status
        place = where_text(item)
        return place if copy["status"] == "on_shelf" else f"{status}; its place is {place}"

    def _owned(self, work_id: str | None) -> bool:
        return bool(work_id and (self.copies.get(work_id) or self.inside.get(work_id)))

    def _series(self, work_id: str) -> list[tuple[dict[str, Any], dict[str, Any]]]:
        return self.series_of.get(work_id, [])

    def _searchable(self, work: dict[str, Any]) -> dict[str, str]:
        copies = [*self.copies.get(work["id"], []), *self.inside.get(work["id"], [])]
        return {
            "title": fold(f"{work['title']} {work.get('subtitle') or ''}"),
            "authors": fold(" ".join(self.author_names(work["id"]))),
            "series": fold(" ".join(s["name"] for s, _ in self._series(work["id"]))),
            "more": fold(
                " ".join(
                    [
                        *work.get("subjects", []),
                        work.get("about") or "",
                        *(c.get("set") or "" for c in copies),
                        *(c.get("text") or "" for c in copies),
                    ]
                )
            ),
        }

    @staticmethod
    def _score(wanted: str, fields: dict[str, str]) -> float:
        title, authors, series = fields["title"], fields["authors"], fields["series"]
        best = max(
            fuzz.token_sort_ratio(wanted, title),
            fuzz.token_set_ratio(wanted, title) * 0.96 if len(title) > 3 else 0,
            fuzz.token_set_ratio(wanted, authors) * 0.94 if authors else 0,
            fuzz.token_set_ratio(wanted, series) * 0.93 if series else 0,
            fuzz.token_set_ratio(wanted, f"{title} {authors}") * 0.98,
        )
        words = [w for w in wanted.split() if len(w) > 2]
        if words:
            text = f"{title} {authors} {series} {fields['more']}"
            hits = sum(1 for w in words if f" {w}" in f" {text}")
            best = max(best, 84 * hits / len(words))
        return best


def where_text(item: dict[str, Any]) -> str:
    """'Blue room, big bookcase, left section, top shelf: 3rd from the left'"""
    where = item["where"]
    place = ", ".join(w for w in (where["room"], where["unit"], where.get("shelf")) if w)
    return f"{place}: {where['spot']}" if where.get("spot") else place


def _volume(volume: dict[str, Any]) -> str:
    position = volume.get("position")
    return f"{position}. {volume['title']}" if position else volume["title"]
