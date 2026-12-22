"""Recorded model answers: the same question costs nothing the second time."""

import pytest
from pydantic_ai import Agent, ModelHTTPError, ModelResponse, TextPart, ToolCallPart
from pydantic_ai.models.function import FunctionModel

from shelf.ai.lens import LensReading, read_lens
from shelf.ai.replay import ReplayMiss, ReplayModel

SHOP, HOME = b"\xff\xd8 a shop window" * 500, b"\xff\xd8 the study" * 500


class Counted:
    """A model that sees another book every time it is asked."""

    def __init__(self) -> None:
        self.times = 0
        self.model = FunctionModel(self._answer, model_name="counted")

    def _answer(self, messages, info) -> ModelResponse:
        self.times += 1
        books = [{"title": f"Book {self.times}", "authors": [], "confidence": 0.9}]
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {"books": books})])


def titles(reading: LensReading) -> list[str]:
    return [b.title for b in reading.books]


async def test_the_same_photo_is_read_only_once(tmp_path):
    reader = Counted()
    first = await read_lens(SHOP, ReplayModel(reader.model, tmp_path))
    # Another day, another run of the program: only the folder is the same.
    again = await read_lens(SHOP, ReplayModel(reader.model, tmp_path, offline=True))
    assert titles(first) == titles(again) == ["Book 1"]
    assert reader.times == 1


async def test_another_photo_or_another_model_is_another_question(tmp_path):
    reader, other = Counted(), Counted()
    other.model = FunctionModel(other._answer, model_name="other")
    await read_lens(SHOP, ReplayModel(reader.model, tmp_path))
    assert titles(await read_lens(HOME, ReplayModel(reader.model, tmp_path))) == ["Book 2"]
    assert titles(await read_lens(SHOP, ReplayModel(other.model, tmp_path))) == ["Book 1"]
    assert (reader.times, other.times) == (2, 1)


async def test_offline_never_reaches_the_model(tmp_path):
    reader = Counted()
    with pytest.raises(ReplayMiss):
        await read_lens(SHOP, ReplayModel(reader.model, tmp_path, offline=True))
    assert reader.times == 0


async def test_a_conversation_with_a_tool_is_replayed_to_the_end(tmp_path):
    def respond(messages, info) -> ModelResponse:
        last = messages[-1].parts[-1]
        if last.part_kind == "tool-return":
            return ModelResponse(parts=[TextPart(f"It is {last.content}.")])
        return ModelResponse(parts=[ToolCallPart("place_of", {"title": "Dune"})])

    agent = Agent()

    @agent.tool_plain
    def place_of(title: str) -> str:
        return {"Dune": "in the loft"}[title]

    model = FunctionModel(respond)
    first = await agent.run("Where is Dune?", model=ReplayModel(model, tmp_path))
    again = await agent.run("Where is Dune?", model=ReplayModel(model, tmp_path, offline=True))
    assert first.output == again.output == "It is in the loft."


async def test_a_failure_is_not_remembered(tmp_path):
    reader = Counted()

    def broken(messages, info):
        raise ModelHTTPError(502, "counted", "out of memory")

    with pytest.raises(ModelHTTPError):
        await read_lens(SHOP, ReplayModel(FunctionModel(broken, model_name="counted"), tmp_path))
    assert titles(await read_lens(SHOP, ReplayModel(reader.model, tmp_path))) == ["Book 1"]
