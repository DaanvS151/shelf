from pydantic_ai import ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from shelf.eval.bakeoff import prepare_image, rescore, run_bakeoff
from shelf.eval.scoring import LabelFile


def oracle_model(labels: LabelFile, image_order: list[str], drop_every: int = 0) -> FunctionModel:
    """Fake model that answers from the labels (optionally dropping some items)."""
    state = {"i": 0}

    def respond(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        # Requests may run concurrently; pick the image from a counter guarded by order.
        image = image_order[state["i"] % len(image_order)]
        state["i"] += 1
        items = []
        for idx, exp in enumerate(labels.images[image].expected):
            if drop_every and idx % drop_every == 0:
                continue
            items.append(
                {
                    "index": idx,
                    "group": 0,
                    "item_kind": str(exp.kind),
                    "orientation": str(exp.orientation or "unknown"),
                    "visible_text": exp.title or "",
                    "title": exp.title,
                    "authors": exp.authors,
                    "confidence": 0.9,
                }
            )
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {"items": items})])

    return FunctionModel(respond, model_name="oracle")


def test_prepare_image_shrinks(samples_dir):
    data = prepare_image(samples_dir / "a-lovely-bones.jpg", max_side=1024)
    assert data[:2] == b"\xff\xd8" and len(data) < 400_000


async def test_bakeoff_end_to_end(samples_dir, tmp_path):
    labels = LabelFile.load(samples_dir / "labels.yaml")
    images = ["a-lovely-bones.jpg"]
    report = await run_bakeoff(
        {
            "perfect": (oracle_model(labels, images), "oracle"),
            "sloppy": (oracle_model(labels, images, drop_every=2), "oracle-sloppy"),
        },
        dataset_dir=samples_dir,
        labels=labels,
        out_dir=tmp_path,
        images=images,
        max_side=1024,
        concurrency=1,
    )
    perfect, sloppy = report.runs
    assert perfect.total.recall == 1.0
    assert 0 < sloppy.total.recall < 1.0
    md = (tmp_path / "report.md").read_text()
    assert "| perfect | oracle |" in md and "missed:" in md
    assert (tmp_path / "raw" / "perfect" / "a-lovely-bones.jpg.json").exists()

    rescored = rescore(tmp_path, labels)
    assert rescored["perfect"][0].recall == 1.0
