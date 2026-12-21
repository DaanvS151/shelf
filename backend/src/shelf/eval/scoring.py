"""Score compartment readings against labelled images.

Matching is fuzzy (titles and authors are normalised: accents, punctuation, leading
articles, "Last, First" author order, initials) and one-to-one (greedy, best pairs first).
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Sequence
from pathlib import Path

import yaml
from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from shelf.ai.schemas import ShelfItem
from shelf.domain.types import ItemKind, Orientation

TITLE_THRESHOLD = 80.0
AUTHOR_THRESHOLD = 80.0
_ARTICLES = {"the", "a", "an", "die", "n", "le", "la", "les", "de", "het", "een"}


# ---------------------------------------------------------------------------------- labels


class LabeledItem(BaseModel):
    title: str | None = None
    authors: list[str] = Field(default_factory=list)
    kind: ItemKind = ItemKind.BOOK
    orientation: Orientation | None = None
    optional: bool = False
    authors_only: bool = False
    notes: str | None = None

    def describe(self) -> str:
        if self.title:
            by = f" by {', '.join(self.authors)}" if self.authors else ""
            return f"{self.title}{by}"
        if self.authors:
            return f"({', '.join(self.authors)})"
        return f"[{self.kind}] {self.notes or ''}".strip()


class LabeledImage(BaseModel):
    expected: list[LabeledItem]


class LabelFile(BaseModel):
    version: int
    status: str
    images: dict[str, LabeledImage]

    @classmethod
    def load(cls, path: str | Path) -> LabelFile:
        return cls.model_validate(yaml.safe_load(Path(path).read_text()))


# ---------------------------------------------------------------------------- normalising


def _fold(text: str) -> str:
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = text.lower().replace("&", " and ")
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_title(title: str) -> str:
    words = _fold(title).split()
    while words and words[0] in _ARTICLES and len(words) > 1:
        words = words[1:]
    return " ".join(words)


def normalize_author(name: str) -> str:
    name = name.strip()
    if "," in name:
        last, _, first = name.partition(",")
        name = f"{first} {last}"
    name = re.sub(r"\.(?=\S)", ". ", name)  # "R.D." -> "R. D."
    return _fold(name)


def title_similarity(item: ShelfItem, expected: LabeledItem) -> float:
    if not expected.title:
        return 0.0
    target = normalize_title(expected.title)
    candidates = [item.title or ""]
    if item.subtitle:
        candidates.append(f"{item.title or ''} {item.subtitle}")
    if item.contents:
        candidates.append("; ".join(item.contents))
        candidates.extend(item.contents)
    best = 0.0
    for cand in candidates:
        norm = normalize_title(cand) if cand else ""
        if not norm:
            continue
        score = max(fuzz.token_set_ratio(norm, target), fuzz.ratio(norm, target))
        best = max(best, score)
    return best


def author_similarity(predicted: Sequence[str], expected: Sequence[str]) -> float | None:
    """Mean over expected authors of the best match among predicted authors (0..100)."""
    if not expected:
        return None
    if not predicted:
        return 0.0
    preds = [normalize_author(p) for p in predicted]
    scores = []
    for exp in expected:
        e = normalize_author(exp)
        scores.append(max(fuzz.token_set_ratio(e, p) for p in preds))
    return sum(scores) / len(scores)


# ------------------------------------------------------------------------------- matching


class Match(BaseModel):
    expected_index: int
    predicted_index: int
    similarity: float
    author_ok: bool | None
    orientation_ok: bool | None


class ImageScore(BaseModel):
    image: str
    required: int
    found_required: int
    found_optional: int
    predicted: int
    author_checked: int
    author_correct: int
    orientation_checked: int
    orientation_correct: int
    non_books_expected: int
    non_books_found: int
    missed: list[str]
    unmatched_predictions: list[str]
    matches: list[Match]

    @property
    def recall(self) -> float:
        return self.found_required / self.required if self.required else 1.0


def _pair_similarity(pred: ShelfItem, exp: LabeledItem) -> float | None:
    if exp.kind in (ItemKind.NON_BOOK, ItemKind.CONTAINER):
        ok = pred.item_kind == exp.kind or (
            exp.kind == ItemKind.CONTAINER and pred.item_kind == ItemKind.NON_BOOK
        )
        return 60.0 if ok else None
    if pred.item_kind == ItemKind.NON_BOOK:
        return None
    if exp.authors_only or not exp.title:
        sim = author_similarity(pred.authors, exp.authors)
        return sim if sim is not None and sim >= AUTHOR_THRESHOLD else None
    sim = title_similarity(pred, exp)
    if sim < TITLE_THRESHOLD:
        return None
    author_sim = author_similarity(pred.authors, exp.authors)
    return sim + (5.0 if author_sim is not None and author_sim >= AUTHOR_THRESHOLD else 0.0)


def _describe_prediction(item: ShelfItem) -> str:
    if item.title:
        by = f" by {', '.join(item.authors)}" if item.authors else ""
        return f"{item.title}{by}"
    text = item.visible_text.strip() or "(no text)"
    return f"[{item.item_kind}] {text[:80]}"


def score_image(image: str, predicted: Sequence[ShelfItem], labels: LabeledImage) -> ImageScore:
    expected = labels.expected
    pairs: list[tuple[float, float, int, int]] = []
    n_exp, n_pred = max(len(expected), 1), max(len(predicted), 1)
    for ei, exp in enumerate(expected):
        for pi, pred in enumerate(predicted):
            sim = _pair_similarity(pred, exp)
            if sim is None:
                continue
            # Tie-break on relative position in reading order.
            distance = abs(ei / n_exp - pi / n_pred)
            pairs.append((-sim, distance, ei, pi))
    pairs.sort()

    used_exp: dict[int, tuple[int, float]] = {}
    used_pred: set[int] = set()
    for neg_sim, _dist, ei, pi in pairs:
        if ei in used_exp or pi in used_pred:
            continue
        used_exp[ei] = (pi, -neg_sim)
        used_pred.add(pi)

    matches: list[Match] = []
    for ei, (pi, sim) in sorted(used_exp.items()):
        exp, pred = expected[ei], predicted[pi]
        a_sim = author_similarity(pred.authors, exp.authors)
        matches.append(
            Match(
                expected_index=ei,
                predicted_index=pi,
                similarity=round(sim, 1),
                author_ok=None if a_sim is None else a_sim >= AUTHOR_THRESHOLD,
                orientation_ok=None
                if exp.orientation is None or pred.orientation == Orientation.UNKNOWN
                else pred.orientation == exp.orientation,
            )
        )

    required = [i for i, e in enumerate(expected) if not e.optional]
    return ImageScore(
        image=image,
        required=len(required),
        found_required=sum(1 for i in required if i in used_exp),
        found_optional=sum(1 for i, e in enumerate(expected) if e.optional and i in used_exp),
        predicted=len(predicted),
        author_checked=sum(1 for m in matches if m.author_ok is not None),
        author_correct=sum(1 for m in matches if m.author_ok),
        orientation_checked=sum(1 for m in matches if m.orientation_ok is not None),
        orientation_correct=sum(1 for m in matches if m.orientation_ok),
        non_books_expected=sum(1 for e in expected if e.kind == ItemKind.NON_BOOK),
        non_books_found=sum(
            1 for i, e in enumerate(expected) if e.kind == ItemKind.NON_BOOK and i in used_exp
        ),
        missed=[expected[i].describe() for i in required if i not in used_exp],
        unmatched_predictions=[
            _describe_prediction(p) for i, p in enumerate(predicted) if i not in used_pred
        ],
        matches=matches,
    )


class TotalScore(BaseModel):
    images: int
    required: int
    found_required: int
    found_optional: int
    author_checked: int
    author_correct: int
    orientation_checked: int
    orientation_correct: int
    non_books_expected: int
    non_books_found: int
    unmatched_predictions: int

    @property
    def recall(self) -> float:
        return self.found_required / self.required if self.required else 1.0

    @property
    def author_accuracy(self) -> float:
        return self.author_correct / self.author_checked if self.author_checked else 1.0

    @property
    def orientation_accuracy(self) -> float:
        return (
            self.orientation_correct / self.orientation_checked if self.orientation_checked else 1.0
        )


def total(scores: Sequence[ImageScore]) -> TotalScore:
    return TotalScore(
        images=len(scores),
        required=sum(s.required for s in scores),
        found_required=sum(s.found_required for s in scores),
        found_optional=sum(s.found_optional for s in scores),
        author_checked=sum(s.author_checked for s in scores),
        author_correct=sum(s.author_correct for s in scores),
        orientation_checked=sum(s.orientation_checked for s in scores),
        orientation_correct=sum(s.orientation_correct for s in scores),
        non_books_expected=sum(s.non_books_expected for s in scores),
        non_books_found=sum(s.non_books_found for s in scores),
        unmatched_predictions=sum(len(s.unmatched_predictions) for s in scores),
    )
