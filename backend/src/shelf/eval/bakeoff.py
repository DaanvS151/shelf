"""Bake-off: run the spine reader over labelled photos with several models and compare them.

Each endpoint is tested on its own (no fallback), so the numbers describe that model.
Raw outputs are saved per endpoint and image, so they can be re-scored later without
calling the models again (``shelf score``).
"""

from __future__ import annotations

import asyncio
import io
import json
import statistics
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from PIL import Image, ImageOps
from pydantic import BaseModel
from pydantic_ai.models import Model
from pydantic_evals import Case, Dataset
from pydantic_evals.evaluators import Evaluator, EvaluatorContext

from shelf.ai.models import OutputMode
from shelf.ai.reader import CompartmentResult, read_compartment
from shelf.eval.scoring import ImageScore, LabeledImage, LabelFile, TotalScore, score_image, total


def prepare_image(path: Path, max_side: int = 2048, quality: int = 90) -> bytes:
    """Apply EXIF rotation, shrink so the longest side is at most ``max_side``, encode JPEG."""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((max_side, max_side))
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=quality)
        return buf.getvalue()


@dataclass
class ReadingScore(Evaluator[str, CompartmentResult, LabeledImage]):
    """pydantic-evals evaluator wrapping ``score_image``."""

    def evaluate(self, ctx: EvaluatorContext[str, CompartmentResult, LabeledImage]) -> dict:
        assert ctx.expected_output is not None
        s = score_image(ctx.inputs, ctx.output.reading.items, ctx.expected_output)
        return {
            "recall": s.recall,
            "author_accuracy": s.author_correct / s.author_checked if s.author_checked else 1.0,
            "unmatched": len(s.unmatched_predictions),
        }


class ImageRun(BaseModel):
    image: str
    ok: bool
    error: str | None = None
    seconds: float | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    served_by: str | None = None
    score: ImageScore | None = None


class EndpointRun(BaseModel):
    endpoint: str
    model: str
    images: list[ImageRun]
    total: TotalScore

    @property
    def median_seconds(self) -> float | None:
        times = [i.seconds for i in self.images if i.seconds is not None]
        return statistics.median(times) if times else None


class BakeoffReport(BaseModel):
    created: str
    labels_status: str
    max_side: int
    runs: list[EndpointRun]


async def run_endpoint(
    name: str,
    model: Model,
    model_label: str,
    *,
    dataset_dir: Path,
    labels: LabelFile,
    images: list[str],
    out_dir: Path,
    max_side: int = 2048,
    concurrency: int = 2,
    timeout: float = 300.0,
    output_mode: OutputMode = OutputMode.TOOL,
) -> EndpointRun:
    raw_dir = out_dir / "raw" / name
    raw_dir.mkdir(parents=True, exist_ok=True)
    results: dict[str, CompartmentResult] = {}

    async def task(image: str) -> CompartmentResult:
        data = await asyncio.to_thread(prepare_image, dataset_dir / image, max_side)
        result = await read_compartment(data, model, output_mode=output_mode)
        results[image] = result
        (raw_dir / f"{image}.json").write_text(result.model_dump_json(indent=2))
        return result

    dataset = Dataset[str, CompartmentResult, LabeledImage](
        name=f"bakeoff-{name}",
        cases=[Case(name=img, inputs=img, expected_output=labels.images[img]) for img in images],
        evaluators=[ReadingScore()],
    )
    report = await dataset.evaluate(
        task, max_concurrency=concurrency, progress=False, task_timeout=timeout
    )

    errors: dict[str, str] = {}
    for failure in getattr(report, "failures", []) or []:
        errors[failure.name] = str(getattr(failure, "error_message", "") or failure)

    runs: list[ImageRun] = []
    for img in images:
        result = results.get(img)
        if result is None:
            runs.append(ImageRun(image=img, ok=False, error=errors.get(img, "no result")))
            continue
        p = result.provenance
        runs.append(
            ImageRun(
                image=img,
                ok=True,
                seconds=p.seconds,
                input_tokens=p.input_tokens,
                output_tokens=p.output_tokens,
                served_by=p.model_name,
                score=score_image(img, result.reading.items, labels.images[img]),
            )
        )
    return EndpointRun(
        endpoint=name,
        model=model_label,
        images=runs,
        total=total([r.score for r in runs if r.score is not None]),
    )


async def run_bakeoff(
    models: dict[str, tuple[Model, str]],
    *,
    dataset_dir: Path,
    labels: LabelFile,
    out_dir: Path,
    images: list[str] | None = None,
    max_side: int = 2048,
    concurrency: int = 2,
    output_mode: OutputMode = OutputMode.TOOL,
) -> BakeoffReport:
    """Run every endpoint over the labelled images; write report.md and report.json."""
    out_dir.mkdir(parents=True, exist_ok=True)
    images = images or sorted(labels.images)
    runs = []
    for name, (model, label) in models.items():
        runs.append(
            await run_endpoint(
                name,
                model,
                label,
                dataset_dir=dataset_dir,
                labels=labels,
                images=images,
                out_dir=out_dir,
                max_side=max_side,
                concurrency=concurrency,
                output_mode=output_mode,
            )
        )
    report = BakeoffReport(
        created=datetime.now(UTC).isoformat(timespec="seconds"),
        labels_status=labels.status,
        max_side=max_side,
        runs=runs,
    )
    (out_dir / "report.json").write_text(report.model_dump_json(indent=2))
    (out_dir / "report.md").write_text(render_markdown(report))
    return report


def rescore(out_dir: Path, labels: LabelFile) -> dict[str, list[ImageScore]]:
    """Score saved raw outputs again (e.g. after correcting labels)."""
    scores: dict[str, list[ImageScore]] = {}
    for endpoint_dir in sorted((out_dir / "raw").iterdir()):
        per_image = []
        for f in sorted(endpoint_dir.glob("*.json")):
            image = f.name.removesuffix(".json")
            if image not in labels.images:
                continue
            result = CompartmentResult.model_validate_json(f.read_text())
            per_image.append(score_image(image, result.reading.items, labels.images[image]))
        scores[endpoint_dir.name] = per_image
    return scores


def _pct(x: float) -> str:
    return f"{100 * x:.0f}%"


def render_markdown(report: BakeoffReport) -> str:
    lines = [
        f"# Spine-reading bake-off, {report.created}",
        "",
        f"Labels: **{report.labels_status}**. Images sent at max {report.max_side} px.",
        "",
        "| Endpoint | Model | Books found | Optional found | Authors right | Orientation right "
        "| Non-books found | Unmatched predictions | Median s/image | Failed |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for run in report.runs:
        t = run.total
        median = f"{run.median_seconds:.1f}" if run.median_seconds is not None else "-"
        failed = sum(1 for i in run.images if not i.ok)
        lines.append(
            f"| {run.endpoint} | {run.model} | {t.found_required}/{t.required} ({_pct(t.recall)}) "
            f"| {t.found_optional} | {_pct(t.author_accuracy)} | {_pct(t.orientation_accuracy)} "
            f"| {t.non_books_found}/{t.non_books_expected} | {t.unmatched_predictions} "
            f"| {median} | {failed} |"
        )
    lines += ["", "## Per image (books found / required)", ""]
    header = "| Image | " + " | ".join(r.endpoint for r in report.runs) + " |"
    lines += [header, "|---|" + "---|" * len(report.runs)]
    images = [i.image for i in report.runs[0].images] if report.runs else []
    for img in images:
        cells = []
        for run in report.runs:
            ir = next(i for i in run.images if i.image == img)
            if not ir.ok or ir.score is None:
                cells.append("failed")
            else:
                cells.append(f"{ir.score.found_required}/{ir.score.required}")
        lines.append(f"| {img} | " + " | ".join(cells) + " |")
    for run in report.runs:
        lines += ["", f"## {run.endpoint}: details", ""]
        for ir in run.images:
            if not ir.ok or ir.score is None:
                lines.append(f"- **{ir.image}**: failed: {ir.error}")
                continue
            s = ir.score
            lines.append(
                f"- **{ir.image}**: {s.found_required}/{s.required}, "
                f"{ir.seconds:.1f}s, served by {ir.served_by}"
            )
            if s.missed:
                lines.append(f"  - missed: {'; '.join(s.missed)}")
            if s.unmatched_predictions:
                lines.append(
                    "  - not in labels (wrong, or labels incomplete): "
                    + "; ".join(s.unmatched_predictions)
                )
    lines.append("")
    return "\n".join(lines)


def dump_json(obj: object) -> str:
    return json.dumps(obj, indent=2, default=str)
