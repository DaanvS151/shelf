from pydantic_ai import BinaryContent, ModelMessage, ModelRequest, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from shelf.ai.prompts import READER_VERSION
from shelf.ai.reader import read_compartment, read_spine
from shelf.domain.types import ItemKind, Orientation, TextDirection

FAKE_JPEG = b"\xff\xd8\xff\xe0fake-image"


def _images_in(messages: list[ModelMessage]) -> list[BinaryContent]:
    found = []
    for m in messages:
        if isinstance(m, ModelRequest):
            for part in m.parts:
                content = getattr(part, "content", None)
                if isinstance(content, list):
                    found += [c for c in content if isinstance(c, BinaryContent)]
    return found


def reading_model(payload: dict) -> FunctionModel:
    def respond(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        images = _images_in(messages)
        assert images and images[0].data == FAKE_JPEG and images[0].media_type == "image/jpeg"
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, payload)])

    return FunctionModel(respond, model_name="fake-vision")


async def test_read_compartment_returns_structured_items_and_provenance():
    payload = {
        "items": [
            {
                "index": 0,
                "group": 0,
                "item_kind": "book",
                "orientation": "flat",
                "text_direction": "horizontal",
                "visible_text": "ALICE SEBOLD | THE LOVELY BONES | PICADOR",
                "title": "The Lovely Bones",
                "authors": ["Alice Sebold"],
                "publisher": "Picador",
                "confidence": 0.97,
                "box": {"x0": 210, "y0": 140, "x1": 560, "y1": 230},
            },
            {
                "index": 1,
                "group": 1,
                "item_kind": "non_book",
                "orientation": "upright",
                "visible_text": "",
                "confidence": 0.9,
                "notes": "plant pot",
            },
        ],
        "obstructions": ["plant pot on top of the stack"],
    }
    result = await read_compartment(FAKE_JPEG, reading_model(payload), hints="A-2-3")
    items = result.reading.items
    assert items[0].title == "The Lovely Bones"
    assert items[0].orientation == Orientation.FLAT
    assert items[0].text_direction == TextDirection.HORIZONTAL
    assert items[1].item_kind == ItemKind.NON_BOOK
    assert result.provenance.model_name == "fake-vision"
    assert result.provenance.prompt_version == READER_VERSION


async def test_read_spine():
    payload = {
        "item_kind": "book",
        "visible_text": "Dover 0-486-29765-9 | Shakespeare | THE TAMING OF THE SHREW",
        "title": "The Taming of the Shrew",
        "authors": ["William Shakespeare"],
        "isbn": "0-486-29765-9",
        "set_name": "Dover Thrift Editions",
        "confidence": 0.9,
    }
    result = await read_spine(FAKE_JPEG, reading_model(payload))
    assert result.reading.isbn == "0-486-29765-9"
