"""Answers about the library, for the voice assistant and for other programs over MCP.

Works on the same snapshot the app has, so everybody gives the same answers.
"""

from __future__ import annotations

import math
import re
from collections import defaultdict
from collections.abc import Callable
from datetime import date
from functools import cached_property
from typing import Any

from rapidfuzz import fuzz

from shelf.domain.colour import colour_name
from shelf.metadata.text import fold

_STATUS = {
    "on_shelf": "on the shelf",
    "out": "taken off the shelf, somewhere in the house",
    "lent": "lent out",
    "missing": "not seen at the last scan",
}


_LANGUAGES = {"af": "Afrikaans", "nl": "Dutch", "fr": "French", "de": "German", "zu": "Zulu"}
_ABOUT_NOTES = {  # where the text about a book came from, unless a catalogue has it
    "model": "written by AI from memory, not from a catalogue",
    "written": "written for this library, not from a catalogue",
}
_READ = {
    "read": "they have read it",
    "reading": "they are reading it",
    "abandoned": "they gave up on it",
    "want": "they want to read it",
    "not_for_me": "it wasn't for them",
}


_MINE = ("status", "rating", "notes", "begun", "finished")  # of what somebody said about a book
_THICK: list[tuple[float, str]] = [(12, "very thin"), (20, "thin"), (42, ""), (55, "thick")]
_FILLERS = frozenset(
    {"the", "a", "an", "of", "and", "in", "s", "series", "serie", "book", "books", "novels",
     "volumes", "saga", "cycle", "trilogy"}
)  # fmt: skip


# What a librarian hears about them: which books, and how many of each.
_THEIRS: list[tuple[str, Callable[[dict[str, Any]], bool]]] = [
    ("They loved", lambda s: s.get("status") == "read" and s.get("rating") == 5),
    ("Not for them", lambda s: s.get("status") == "not_for_me"),
    ("They want to read", lambda s: s.get("status") == "want"),
    ("They are reading", lambda s: s.get("status") == "reading"),
]
_BOOKS_TOLD, _BOOKS_TOLD_THE_OTHERS = 15, 6
_TOLD_THE_OTHERS = 20  # of what they told


_SMALL = frozenset({"the", "a", "an", "and", "by", "of", "in", "die", "en", "n", "van", "deur"})
# What stands apart on a spine: "FOUNDATION | Isaac Asimov".
_APART = re.compile(r"[|,;:/()\[\]]| [-\u2013\u2014] ")
# "A Crown of Swords (The Wheel of Time, Book 7)": what comes after the title.
_TAIL = re.compile(r"\s*[(\[][^)\]]*[)\]]$")


# "The one with the dog", "that book about a circus": somebody describes a book.
_DESCRIBED = re.compile(
    r"\b(?:one|book|story|novel|something|boek|storie|een|iets)\b.*"
    r"\b(?:with|about|where|when|who|whose|had|has|set in|met|oor|waar|wat)\b",
    re.IGNORECASE | re.DOTALL,
)
# Words that tell no book from another. The app has the same (demo/librarian.ts).
_NO_SIGN = frozenset(
    {"about", "after", "again", "all", "already", "and", "any", "are", "back", "before", "big",
     "boek", "book", "but", "called", "can", "could", "did", "die", "does", "ever", "for",
     "from", "funny", "gave", "get", "give", "good", "got", "had", "has", "have", "her", "him",
     "his", "how", "its", "just", "know", "life", "like", "long", "look", "looking", "love",
     "met", "more", "nie", "not", "novel", "now", "off", "old", "one", "oor", "our", "out",
     "over", "people", "pls", "read", "reading", "really", "said", "say", "see", "set", "she",
     "should", "some", "something", "story", "take", "tell", "that", "the", "their", "them",
     "then", "there", "they", "think", "this", "too", "two", "use", "van", "very", "want", "was",
     "wat", "were", "what", "when", "where", "which", "who", "whose", "why", "will", "with",
     "word", "would", "writer", "wrote", "yes", "yet", "you", "your"}
)  # fmt: skip
# Together, two rare words are about 1.6. One of them has to be rare by itself: "father", "end" and
# "world" are in many. And how near a second book must come to the best one.
_ENOUGH, _RARE, _AS_WELL = 1.25, 0.7, 0.8
_AFRIKAANS = re.compile(r"(?:^|\s)['\u2019]n\s|\b(?:en|van|vir) die\b", re.IGNORECASE)


def _signs(text: str) -> set[str]:
    words = {w for w in fold(text).split() if len(w) > 2}
    return {w.removesuffix("s") for w in words - _NO_SIGN}


def _told(name: str) -> str:
    """The words that tell one series from another: "the Witcher series" is "witcher"."""
    words = fold(name).split()
    return " ".join(w for w in words if w not in _FILLERS) or " ".join(words)


def _telling(title: str) -> str:
    """The words of a title that matter: "The Path of Daggers" is "path daggers"."""
    return " ".join(w for w in fold(title).split() if w not in _SMALL)


def _parts(text: str) -> set[str]:
    """What stands apart on a spine, and what a few in a row say together: a title can be on two
    lines."""
    parts = [p for part in _APART.split(text) if (p := _telling(part))]
    runs = range(len(parts))
    return {" ".join(parts[i : j + 1]) for i in runs for j in runs[i : i + 3]}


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
            whole = next((v["inside"] for v in series["volumes"] if v.get("inside")), None)
            if whole:  # our one-volume edition of it all
                self.series_of[whole].append((series, {}))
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

    def described(self, text: str) -> list[str]:
        """The books that "the one with the dog and the mute boy" may be: those whose description
        has the rarest words of the question. Empty when none stands out."""
        if not _DESCRIBED.search(text):
            return []
        about = {
            w: _signs(f"{work['title']} {work.get('about') or ''}")
            for w, work in self.works.items()
            if self._owned(w)
        }
        asked = _signs(text)
        many = {sign: sum(sign in signs for signs in about.values()) for sign in asked}
        whole = math.log(max(2, len(about)))
        rare = {sign: math.log(len(about) / n) / whole for sign, n in many.items() if n}
        found = [
            (sum(same), w)
            for w, signs in about.items()
            if len(same := [rare[sign] for sign in asked & signs]) > 1 and max(same) >= _RARE
        ]
        best = max((score for score, _ in found), default=0)
        if best < _ENOUGH:
            return []
        likely = [f for f in found if f[0] >= best * _AS_WELL]
        return [w for _, w in sorted(likely, key=lambda f: -f[0])[:3]]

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
            card["reader"] = {k: state[k] for k in _MINE if state.get(k)}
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
            if source := _ABOUT_NOTES.get(work.get("aboutBy")):
                card["about_note"] = source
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

    def series(self, name: str | None = None, marked: bool = False) -> list[dict[str, Any]]:
        """Series in the house: which volumes are here, probably here, and missing. ``marked``: each
        missing one with the mark a librarian writes after it, "[+Dune Messiah | Frank Herbert]"."""
        found = [
            (fuzz.token_set_ratio(_told(name), _told(s["name"])) if name else 100, s)
            for s in self.snapshot["series"]
        ]
        out = []
        for score, series in sorted(found, key=lambda x: -x[0]):
            if score < 80:
                break
            main = [v for v in series["volumes"] if not v.get("extra")]
            here = [v for v in main if self._owned(v.get("work") or v.get("inside"))]
            by = {
                words[-1]
                for v in here
                for name in self.author_names(v.get("work") or v["inside"])
                if (words := fold(name).split())
            }
            maybe = [v for v in main if v not in here and self._on_a_spine(v["title"], by)]
            status = {
                "series": series["name"],
                "have": [_volume(v) for v in here],
                "missing": [
                    _volume(v) + (self._mark(series, v) if marked else "")
                    for v in main
                    if v not in here and v not in maybe
                ],
            }
            if maybe:
                status["probably_here_not_confirmed"] = [_volume(v) for v in maybe]
            out.append(status)
        return out

    def _mark(self, series: dict[str, Any], volume: dict[str, Any]) -> str:
        """By who wrote it, or else by whoever wrote all that we have of the series."""
        by = volume.get("authors")
        if not by:
            works = [v["work"] for v in series["volumes"] if v.get("work") in self.works]
            each = [names for w in works if (names := self.author_names(w))]
            by = [n for n in each[0] if all(n in names for names in each)] if each else []
        return f" [+{' | '.join([volume['title'], *by[:1]])}]"

    def _on_a_spine(self, title: str, surnames: set[str]) -> bool:
        """Whether a spine nobody confirmed, or a volume of ours with more titles on it, says this.
        The app has the same rule (data/library.ts, probably). A title among other words needs its
        writer beside it: anybody can have written "The Enemy"."""
        wanted = _telling(title)
        if len(wanted) < 4:
            return False
        return any(
            (wanted == whole and unsigned)
            or (wanted in parts and (not surnames or not surnames.isdisjoint(words)))
            for whole, unsigned, parts, words in self._spines
        )

    @cached_property
    def _spines(self) -> list[tuple[str, bool, set[str], set[str]]]:
        """Of each such spine what it is called, whether nobody knows by whom, what stands apart
        on it, and all its words."""
        out = []
        for item in self.snapshot["items"]:
            if item["kind"] == "book" and not item.get("copy"):
                maybe = (item.get("question") or {}).get("candidate") or {}
                name = item.get("label") or maybe.get("title") or ""
                said = [name, item.get("text"), maybe.get("title"), *(maybe.get("contents") or [])]
                out.append((name, said, maybe.get("authors") or [], set()))
        for copy in self.snapshot["copies"]:
            title = self.works[copy["work"]]["title"]
            # Printed on it, but not what it is called.
            sets = [copy.get("set") or "", *(s["name"] for s, _ in self._series(copy["work"]))]
            besides = {form(name) for name in sets for form in (_told, _telling)}
            by = self.author_names(copy["work"])
            out.append((title, [title, copy.get("text")], by, besides))
        return [
            (
                _telling(_TAIL.sub("", name)),
                not authors,
                {part for text in said if text for part in _parts(text)} - besides,
                set(fold(" ".join([*filter(None, said), *authors])).split()),
            )
            for name, said, authors, besides in out
        ]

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
            "ornaments": sum(1 for i in self.snapshot["items"] if i["kind"] == "prop"),
            "places": self.places(),
            "most_books_by": sorted(authors.items(), key=lambda a: -a[1])[:8],
            "lent_out": len(self.on_loan()),
        }

    def ornaments(self, text: str = "") -> list[dict[str, Any]]:
        """What stands between the books. Eight pawns on one shelf are one find, not eight."""
        wanted = {w for w in fold(text).split() if len(w) > 2 and w not in _FILLERS}
        found: dict[tuple[str, str], dict[str, Any]] = {}
        for item in self.snapshot["items"]:
            name = item.get("label") or ""
            if item["kind"] != "prop" or not name or name.startswith("Something "):
                continue  # nobody knows what it is
            what = item.get("is") or name
            if text and not wanted & {*fold(f"{name} {what}").split()}:
                continue
            thing = found.setdefault(
                (item["shelf"], name),
                {"id": item["id"], "name": name, "where": where_text(item), "how_many": 0},
            )
            thing["how_many"] += 1
            if what != name:
                thing["what"] = what
        return list(found.values())

    # -------------------------------------------------------------------- by heart

    def catalogue(self, numbers: dict[str, int] | None = None) -> str:
        """The whole library as one text, shelf by shelf, for a model to know by heart.

        Every book gets a short number (b1, b2...), and every ornament too (o3). ``numbers`` keeps
        them (work id, or "item:<id>", to number); hand the same dict in again and they keep
        their number while the library changes.
        """
        numbers = {} if numbers is None else numbers
        rooms = {r["id"]: r["name"] for r in self.snapshot["rooms"]}
        crowded = [u["room"] for u in self.snapshot["units"]]
        on_shelf: dict[str, list[dict[str, Any]]] = defaultdict(list)
        unread: dict[str, int] = defaultdict(int)
        for item in self.snapshot["items"]:
            if item.get("copy"):
                on_shelf[item["shelf"]].append(item)
            elif item["kind"] == "book":
                unread[item["shelf"]] += 1
        copies = {c["id"]: c for c in self.snapshot["copies"]}
        shelf_of = {i["id"]: i["shelf"] for i in self.snapshot["items"]}
        things: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for thing in self.ornaments():
            things[shelf_of[thing["id"]]].append(thing)
        lines: list[str] = []
        for unit in self.snapshot["units"]:
            place = [rooms[unit["room"]]]
            if crowded.count(unit["room"]) > 1:
                place.append(unit["name"])
            for shelf in unit["compartments"]:
                items = on_shelf[shelf["id"]]
                if not items and not unread[shelf["id"]] and not things[shelf["id"]]:
                    continue
                more = unread[shelf["id"]]
                tail = f" (and {more} more that nobody has named yet)" if more else ""
                lines.append(f"\n## {', '.join([*place, shelf['name']])}{tail}")
                lines += [self._entry(copies[i["copy"]], i, numbers) for i in items]
                if here := [_thing(t, numbers) for t in things[shelf["id"]]]:
                    lines.append(f"Ornaments here, not books: {'; '.join(here)}")
        loose = [c for c in self.snapshot["copies"] if c["id"] not in self.items]
        if loose:
            lines.append("\n## Not on a shelf")
            lines += [self._entry(c, None, numbers) for c in loose]
        wishes = self.snapshot.get("wishlist", [])
        lines.append("\n## On the wish list, not in the house")
        lines += [
            " · ".join([w["title"], *w.get("authors", [])[:1], *filter(None, [w.get("note")])])
            for w in wishes
        ] or ["Nothing."]
        gaps = [
            "; ".join(
                f"{what} {_brief(s[key])}"
                for key, what in (
                    ("have", f"{s['series']}: have"),
                    ("probably_here_not_confirmed", "probably here, not confirmed"),
                    ("missing", "missing"),
                )
                if s.get(key)
            )
            for s in self.series(marked=True)
            if s["have"] and (s["missing"] or "probably_here_not_confirmed" in s)
        ]
        if gaps:
            lines += ["\n## Series with books missing", *gaps]
        total = sum(unread.values())
        titles = sum(self._owned(w) for w in self.works)
        head = f"They have {len(copies) + total} books"
        if total:
            head += (
                f". {len(copies)} of them are known, with {titles} different titles in them; of the"
                f" other {total} nobody has read the spine yet, so a book that isn't listed may"
                " still be here"
            )
        else:
            head += f", with {titles} different titles in them"
        return f"{head}.\n" + "\n".join(lines)

    def about_them(
        self, numbers: dict[str, int] | None = None, memories: dict[str, int] | None = None
    ) -> str:
        """What is known of the one who asks, a line for each thing they told and one for each kind
        of book. ``memories`` keeps the numbers of what they told (m1, m2...), as ``numbers`` does
        for the books. Without them it is shorter, for the others in the book club, who only
        listen. Empty when nothing is known."""
        noted = self.snapshot.get("memories") or []
        lines = [
            f"m{memories.setdefault(m['id'], len(memories) + 1)} {m['text']}"
            if memories is not None
            else f"- {m['text']}"
            for m in (noted if memories is not None else noted[-_TOLD_THE_OTHERS:])
        ]
        most = _BOOKS_TOLD if numbers is not None else _BOOKS_TOLD_THE_OTHERS
        for said, which in _THEIRS:
            books = [
                self._called(work, numbers)
                for work, state in self.states.items()
                if self._owned(work) and work in self.works and which(state)
            ]
            if books:
                # The last ones: in the app that is what they said last.
                more = f"; and {len(books) - most} more" if len(books) > most else ""
                lines.append(f"{said}: {'; '.join(books[-most:])}{more}")
        return "\n".join(lines)

    def _called(self, work: str, numbers: dict[str, int] | None) -> str:
        by = " and ".join(self.author_names(work)[:2])
        title = f"{self.works[work]['title']}{f' by {by}' if by else ''}"
        if numbers is None:
            return title
        return f"b{numbers.setdefault(work, len(numbers) + 1)} {title}"

    def _entry(
        self, copy: dict[str, Any], item: dict[str, Any] | None, numbers: dict[str, int]
    ) -> str:
        work = self.works[copy["work"]]
        number = numbers.setdefault(work["id"], len(numbers) + 1)
        parts = [f"b{number} {work['title']}", ", ".join(self.author_names(work["id"])[:2])]
        if work.get("year"):
            parts.append(str(work["year"]))
        if (language := self._language(copy)) not in (None, "en"):
            parts.append(f"in {_LANGUAGES.get(language, language)}")
        parts += [
            f"{s['name']} {v.get('position') or ''}".strip()
            for s, v in self._series(work["id"])[:1]
        ]
        if copy.get("contents"):
            inside = [self.works[w]["title"] for w in copy["contents"] if w != work["id"]]
            parts.append(f"contains {', '.join(inside)}")
        if work.get("pages"):  # "something short", "I never finish fat books"
            parts.append(f"{work['pages']} pages")
        if item is not None:
            parts += [_looks(item, copy.get("art") or {}), item["where"].get("spot") or ""]
        if copy["status"] != "on_shelf":
            status = _STATUS.get(copy["status"], copy["status"])
            if copy.get("loan"):
                status = _lent(copy["loan"])
            parts.append(status.upper())
        state = self.states.get(work["id"]) or {}
        parts += [_READ.get(state.get("status") or "", "") + _finished(state)]
        if state.get("rating"):
            parts.append(f"they gave it {state['rating']} of 5")
        return " · ".join(p for p in parts if p)

    # ---------------------------------------------------------------------- helpers

    def _language(self, copy: dict[str, Any]) -> str | None:
        """What was noted, unless the title plainly says Afrikaans: "Die Uile en die rampokkers",
        or another "Die ..." by somebody of whom we have an Afrikaans book."""
        noted = copy.get("language")
        if noted not in (None, "en"):
            return noted
        work = self.works[copy["work"]]
        begins = re.match(r"die\s", work["title"], re.IGNORECASE)
        theirs = begins and not self._in_afrikaans.isdisjoint(work.get("authors", []))
        return "af" if theirs or _AFRIKAANS.search(work["title"]) else noted

    @cached_property
    def _in_afrikaans(self) -> set[str]:
        copies = [c for c in self.snapshot["copies"] if c.get("language") == "af"]
        return {a for c in copies for a in self.works[c["work"]].get("authors", [])}

    def some_titles(self, most: int, chance: int) -> list[str]:
        """ "Dune by Frank Herbert", spread over the house; others with another ``chance``."""
        owned = [w for w in self.works if self.copies.get(w)]
        step = max(1, len(owned) // most)
        some = owned[chance % step :: step][:most]
        by = [", ".join(self.author_names(w)[:1]) for w in some]
        return [
            f"{self.works[w]['title']}{f' by {name}' if name else ''}"
            for w, name in zip(some, by, strict=True)
        ]

    def author_names(self, work_id: str) -> list[str]:
        return [self.authors[a]["name"] for a in self.works[work_id].get("authors", [])]

    def copy_line(self, copy: dict[str, Any]) -> str:
        """One copy in words: status and place."""
        item = self.items.get(copy["id"])
        status = _STATUS.get(copy["status"], copy["status"])
        if copy.get("loan"):
            status = _lent(copy["loan"])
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


def _lent(loan: dict[str, Any]) -> str:
    """ "lent to Anna since 1 December 2026" """
    day = date.fromisoformat(loan["since"][:10])
    return f"lent to {loan['to']} since {day.day} {day:%B %Y}"


def _finished(state: dict[str, Any]) -> str:
    """ ", finished 24 December 2026", ", finished in May 2019", ", long ago" """
    on = state.get("finished")
    if not on or state.get("status") != "read":
        return ""
    if not on[0].isdigit():
        return f", {on}"
    year, month, day = [*map(int, on.split("-")), 0, 0][:3]
    named = f"{date(year, month, 1):%B} {year}" if month else str(year)
    return f", finished {day} {named}" if day else f", finished in {named}"


def _thickness(mm: float) -> str:
    """Only what stands out: most books are neither thin nor thick."""
    return next((word for most, word in _THICK if mm < most), "very thick")


def _looks(item: dict[str, Any], art: dict[str, Any]) -> str:
    """ "thick, dark red": how to recognise it. In words, because what stands here is said aloud.
    What was printed (``art``) knows better than the photo, which can be dark, or show a part of the
    cover next to the spine."""
    looks = []
    box, size = item.get("box"), item.get("size")
    if size:
        looks.append(_thickness(size[0]))
    elif box and not (item.get("lean") and abs(item["lean"]) > 6):
        start, end = art.get("share") or (0, 1)
        thick = box[3] - box[1] if item.get("flat") else box[2] - box[0]
        looks.append(_thickness(thick * (end - start)))
    if colour := art.get("colour") or item.get("colour"):
        looks.append(colour_name(colour))
    return ", ".join(word for word in looks if word)


def _thing(thing: dict[str, Any], numbers: dict[str, int]) -> str:
    """ "o5 Hedwig (wooden owl)", "o9 Chess pawn (8 of them)" """
    number = numbers.setdefault(f"item:{thing['id']}", len(numbers) + 1)
    many = f"{thing['how_many']} of them" if thing["how_many"] > 1 else ""
    more = ", ".join(p for p in (thing.get("what"), many) if p)
    return f"o{number} {thing['name']}{f' ({more})' if more else ''}"


def _brief(volumes: list[str], most: int = 40) -> str:
    more = len(volumes) - most
    return ", ".join(volumes[:most]) + (f" and {more} more" if more > 0 else "")


def _volume(volume: dict[str, Any]) -> str:
    position = volume.get("position")
    return f"{position}. {volume['title']}" if position else volume["title"]
