"""A stand-in for Open Library, its covers and Wikidata, so tests never leave the machine."""

from __future__ import annotations

import json
import zlib
from urllib.parse import parse_qs

import cv2
import httpx
import numpy as np

from shelf.metadata.text import fold

SERIES = {
    "Dune": ("Q1", "Dune", "1"),
    "Dune Messiah": ("Q1", "Dune", "2"),
    "Children of Dune": ("Q1", "Dune", "3"),
}
AUTHORS = {
    "Dune": "Frank Herbert",
    "Dune Messiah": "Frank Herbert",
    "Children of Dune": "Frank Herbert",
    "The Hobbit": "J. R. R. Tolkien",
    "Emma": "Jane Austen",
    "Fiela se Kind": "Dalene Matthee",
    "Lolita": "Vladimir Nabokov",
    "Saturday": "Ian McEwan",
    "Shantaram": "G. D. Roberts",
    "Piranesi": "Susanna Clarke",
}


def _number(text: str) -> int:
    return zlib.crc32(text.encode()) % 10**6


def _cover() -> bytes:
    image = np.random.default_rng(1).integers(0, 255, (300, 200, 3), np.uint8)
    return cv2.imencode(".jpg", image)[1].tobytes()


class FakeWeb:
    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.wikidata_down = False

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self._answer)

    def _answer(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        host, path = request.url.host, request.url.path
        if host == "covers.openlibrary.org":
            return httpx.Response(200, content=_cover())
        if host == "query.wikidata.org":
            if self.wikidata_down:
                return httpx.Response(400)
            sparql = parse_qs(request.content.decode())["query"][0]
            return httpx.Response(200, json=self._wikidata(sparql))
        if host == "books.google.com":
            return httpx.Response(200, json={"feed": {"entry": []}})
        if path == "/search.json":
            return httpx.Response(200, json={"docs": self._search(request.url.params)})
        if path.startswith("/works/"):
            title = next((t for t in AUTHORS if f"/works/OL{_number(t)}W.json" == path), None)
            if title is None:
                return httpx.Response(404)
            author = _number(AUTHORS[title])
            return httpx.Response(
                200,
                json={
                    "description": {"value": f"What {title} is about, in one line."},
                    "subjects": ["Fiction", "Family"],
                    "authors": [{"author": {"key": f"/authors/OL{author}A"}}],
                },
            )
        if path.startswith("/authors/"):
            name = next(a for a in AUTHORS.values() if f"/authors/OL{_number(a)}A.json" == path)
            return httpx.Response(200, json={"name": name, "bio": f"{name} wrote books."})
        return httpx.Response(404)

    @staticmethod
    def _search(params: httpx.QueryParams) -> list[dict]:
        wanted = fold(params.get("title") or params.get("q") or "")

        def fits(title: str, author: str) -> bool:
            if fold(title) == wanted:
                return True
            words, name = set(wanted.split()), set(fold(title).split())  # a title and its writer
            return "q" in params and name < words <= name | set(fold(author).split())

        return [
            {
                "key": f"/works/OL{_number(title)}W",
                "title": title,
                "author_name": [author],
                "cover_i": _number(title) + 1,
                "edition_count": 40,
                "first_publish_year": 1965,
            }
            for title, author in AUTHORS.items()
            if fits(title, author)
        ]

    @staticmethod
    def _wikidata(sparql: str) -> dict:
        rows = []
        for title, (qid, series, position) in SERIES.items():
            if f"wd:{qid} " in sparql or json.dumps(title) in sparql:
                cells = {
                    "label": title,
                    "item": f"http://www.wikidata.org/entity/Q{_number(title)}",
                    "work": f"http://www.wikidata.org/entity/Q{_number(title)}",
                    "workLabel": title,
                    "author": "http://www.wikidata.org/entity/Q7",
                    "authorLabel": AUTHORS[title],
                    "series": f"http://www.wikidata.org/entity/{qid}",
                    "seriesLabel": series,
                    "ordinal": position,
                }
                rows.append({k: {"type": "literal", "value": v} for k, v in cells.items()})
        return {"results": {"bindings": rows}}
