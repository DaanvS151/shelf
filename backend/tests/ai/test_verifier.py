import json

from pydantic_ai import ModelMessage, ModelRequest, ModelResponse, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from shelf.ai.schemas import OutcomeStatus, SpineReading
from shelf.ai.verifier import (
    DetectionContext,
    VerifierDeps,
    approve,
    deny,
    verify_detection,
)
from shelf.domain.types import BookCandidate, ItemKind

LOVELY_BONES = BookCandidate(
    source="openlibrary", source_id="OL1W", title="The Lovely Bones", authors=["Alice Sebold"]
)
GREENE_OMNIBUS = BookCandidate(
    source="openlibrary",
    source_id="OL9W",
    title="The Third Man; The Quiet American; ...",
    authors=["Graham Greene"],
)
GREENE_SEQUEL = BookCandidate(
    source="openlibrary",
    source_id="OL10W",
    title="Brighton Rock; The Power and the Glory; ...",
    authors=["Graham Greene"],
)


class FakeBooks:
    def __init__(self, results: list[BookCandidate]):
        self.results = results
        self.queries: list[dict] = []

    async def search(self, *, title=None, author=None, isbn=None):
        self.queries.append({"title": title, "author": author, "isbn": isbn})
        return self.results


def deps_for(reading: SpineReading, books: FakeBooks) -> VerifierDeps:
    return VerifierDeps(
        detection=DetectionContext(detection_id="d1", compartment_label="A-2-3", reading=reading),
        books=books,
    )


def tool_returns(messages: list[ModelMessage]) -> list[ToolReturnPart]:
    return [
        p
        for m in messages
        if isinstance(m, ModelRequest)
        for p in m.parts
        if isinstance(p, ToolReturnPart)
    ]


def scripted(steps):
    """FunctionModel that plays one step per model call; each step sees the messages so far."""
    calls = {"n": 0}

    def respond(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        step = steps[calls["n"]]
        calls["n"] += 1
        name, args = step(messages, info)
        return ModelResponse(parts=[ToolCallPart(name, args)])

    return FunctionModel(respond, model_name="fake-verifier")


def final(status, confidence, rationale):
    def step(messages, info):
        return info.output_tools[0].name, {
            "status": status,
            "confidence": confidence,
            "rationale": rationale,
        }

    return step


async def test_confident_identification_is_saved_without_asking():
    books = FakeBooks([LOVELY_BONES])
    reading = SpineReading(
        item_kind=ItemKind.BOOK,
        visible_text="ALICE SEBOLD | THE LOVELY BONES",
        title="The Lovely Bones",
        authors=["Alice Sebold"],
        confidence=0.97,
    )
    model = scripted(
        [
            lambda m, i: ("search_book_data", {"title": "The Lovely Bones", "author": "Sebold"}),
            lambda m, i: (
                "commit_identification",
                {"ref": "r1", "confidence": 0.96, "rationale": "Exact"},
            ),
            final("confirmed", 0.96, "Title and author read clearly; one match."),
        ]
    )
    deps = deps_for(reading, books)
    result = await verify_detection(deps, model)
    assert not result.needs_person
    assert result.outcome.status == OutcomeStatus.CONFIRMED
    assert [c.candidate.source_id for c in result.commits] == ["OL1W"]
    assert result.commits[0].approved_by_person is False
    assert books.queries == [{"title": "The Lovely Bones", "author": "Sebold", "isbn": None}]


async def test_unsure_identification_waits_for_a_person_and_learns_from_a_denial():
    books = FakeBooks([GREENE_OMNIBUS, GREENE_SEQUEL])
    reading = SpineReading(
        item_kind=ItemKind.BOOK,
        visible_text="GRAHAM GREENE | Heinemann/Octopus",
        authors=["Graham Greene"],
        publisher="Heinemann/Octopus",
        confidence=0.4,
    )

    def second_commit(messages, info):
        denial = [p for p in tool_returns(messages) if "hint" in str(p.content)]
        assert denial, "the person's hint must reach the model"
        assert "Brighton Rock" in str(denial[-1].content)
        return "commit_identification", {
            "ref": "r2",
            "confidence": 0.7,
            "rationale": "User says it contains Brighton Rock",
        }

    model = scripted(
        [
            lambda m, i: ("search_book_data", {"author": "Graham Greene"}),
            lambda m, i: (
                "commit_identification",
                {"ref": "r1", "confidence": 0.5, "rationale": "Guess"},
            ),
            second_commit,
            final("confirmed", 0.7, "Approved by the user."),
        ]
    )
    deps = deps_for(reading, books)

    first = await verify_detection(deps, model)
    assert first.needs_person
    assert first.pending.approvals[0].tool_name == "commit_identification"
    meta = first.pending.metadata[first.pending.approvals[0].tool_call_id]
    assert meta["detection_id"] == "d1" and meta["confidence"] == 0.5
    assert deps.commits == []  # nothing saved yet

    second = await verify_detection(
        deps,
        model,
        message_history=first.messages,
        answers=deny(first.pending, "It's the one with Brighton Rock in it"),
    )
    assert second.needs_person  # 0.7 is still below the threshold
    assert deps.commits == []

    third = await verify_detection(
        deps, model, message_history=second.messages, answers=approve(second.pending)
    )
    assert third.outcome.status == OutcomeStatus.CONFIRMED
    assert [c.candidate.source_id for c in deps.commits] == ["OL10W"]
    assert deps.commits[0].approved_by_person is True


async def test_confident_not_a_book():
    reading = SpineReading(
        item_kind=ItemKind.NON_BOOK, visible_text="Mortein", confidence=0.95, notes="air freshener"
    )
    model = scripted(
        [
            lambda m, i: (
                "mark_not_a_book",
                {"what": "air freshener", "confidence": 0.97, "rationale": "Plastic dispenser"},
            ),
            final("not_a_book", 0.97, "Air freshener, not a book."),
        ]
    )
    deps = deps_for(reading, FakeBooks([]))
    result = await verify_detection(deps, model)
    assert result.outcome.status == OutcomeStatus.NOT_A_BOOK
    assert deps.commits[0].status == OutcomeStatus.NOT_A_BOOK


async def test_a_wrong_reference_is_sent_back_and_a_local_book_needs_a_title():
    reading = SpineReading(
        item_kind=ItemKind.BOOK, visible_text="DIE UILE", title="Die Uile", confidence=0.9
    )

    def after_refusal(messages, info):
        return "commit_identification", {
            "title": "Die Uile in die gimnasium",
            "authors": ["Cor Dirks"],
            "confidence": 0.9,
            "rationale": "Printed on the spine",
        }

    model = scripted(
        [
            lambda m, i: (
                "commit_identification",
                {"ref": "r9", "confidence": 0.9, "rationale": "Made-up reference"},
            ),
            after_refusal,
            final("confirmed", 0.9, "Read from the spine."),
        ]
    )
    deps = deps_for(reading, FakeBooks([]))
    await verify_detection(deps, model)
    (commit,) = deps.commits
    assert commit.candidate.source == "model"
    assert commit.candidate.title == "Die Uile in die gimnasium"
    assert commit.candidate.authors == ["Cor Dirks"]


def test_detection_prompt_includes_neighbours():
    from shelf.ai.verifier import Neighbour, _describe_detection

    ctx = DetectionContext(
        detection_id="d7",
        compartment_label="B-2-1",
        reading=SpineReading(
            item_kind=ItemKind.BOOK,
            visible_text="C J Langenhoven | 13",
            volume="13",
            confidence=0.6,
        ),
        neighbours=[
            Neighbour(
                detection_id="d6",
                position="left",
                reading=SpineReading(
                    item_kind=ItemKind.BOOK,
                    visible_text="12",
                    volume="12",
                    set_name="C J Langenhoven",
                    confidence=0.9,
                ),
            )
        ],
    )
    text = _describe_detection(ctx)
    assert "B-2-1" in text and "Neighbour left" in text and json.dumps("12") in text
