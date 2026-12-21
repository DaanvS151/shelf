"""Spine reader: turns a compartment photo (or one spine crop) into structured readings."""

from __future__ import annotations

import time
from typing import Any

from pydantic import BaseModel
from pydantic_ai import Agent, BinaryContent, ModelResponse, NativeOutput, PromptedOutput
from pydantic_ai.models import Model

from shelf.ai.models import OutputMode
from shelf.ai.prompts import (
    COMPARTMENT_TASK,
    READER_INSTRUCTIONS,
    READER_VERSION,
    SPINE_TASK,
    STRIPS_TASK,
)
from shelf.ai.schemas import CompartmentReading, SpineReading, StripSheetReading


class Provenance(BaseModel):
    """Which model produced a result, with which prompt, how fast and at what token cost."""

    model_name: str | None
    prompt_version: str
    seconds: float
    input_tokens: int | None = None
    output_tokens: int | None = None


class CompartmentResult(BaseModel):
    reading: CompartmentReading
    provenance: Provenance


class SpineResult(BaseModel):
    reading: SpineReading
    provenance: Provenance


class StripsResult(BaseModel):
    reading: StripSheetReading
    provenance: Provenance


def _output_spec(output_type: type[BaseModel], mode: OutputMode) -> Any:
    if mode == OutputMode.NATIVE:
        return NativeOutput(output_type)
    if mode == OutputMode.PROMPTED:
        return PromptedOutput(output_type)
    return output_type


def _served_by(messages: list[Any]) -> str | None:
    for message in reversed(messages):
        if isinstance(message, ModelResponse):
            return message.model_name
    return None


def _provenance(result: Any, started: float) -> Provenance:
    usage = result.usage
    return Provenance(
        model_name=_served_by(result.all_messages()),
        prompt_version=READER_VERSION,
        seconds=round(time.monotonic() - started, 3),
        input_tokens=getattr(usage, "input_tokens", None),
        output_tokens=getattr(usage, "output_tokens", None),
    )


async def _read[T: BaseModel](
    task: str,
    image: bytes,
    model: Model,
    output_type: type[T],
    *,
    media_type: str,
    output_mode: OutputMode,
    hints: str | None,
) -> tuple[T, Provenance]:
    agent: Agent[None, T] = Agent(
        instructions=READER_INSTRUCTIONS,
        output_type=_output_spec(output_type, output_mode),
        retries=2,
        name="spine_reader",
    )
    prompt: list[Any] = [task]
    if hints:
        prompt.append(f"Context: {hints}")
    prompt.append(BinaryContent(data=image, media_type=media_type))
    started = time.monotonic()
    result = await agent.run(prompt, model=model)
    return result.output, _provenance(result, started)


async def read_compartment(
    image: bytes,
    model: Model,
    *,
    media_type: str = "image/jpeg",
    output_mode: OutputMode = OutputMode.TOOL,
    hints: str | None = None,
) -> CompartmentResult:
    """Read every item in one compartment photo.

    ``hints`` can carry context such as "compartment A-2-3; last scan held the Reader's
    Digest classics set".
    """
    reading, provenance = await _read(
        COMPARTMENT_TASK,
        image,
        model,
        CompartmentReading,
        media_type=media_type,
        output_mode=output_mode,
        hints=hints,
    )
    return CompartmentResult(reading=reading, provenance=provenance)


async def read_spine(
    crop: bytes,
    model: Model,
    *,
    media_type: str = "image/jpeg",
    output_mode: OutputMode = OutputMode.TOOL,
    hints: str | None = None,
) -> SpineResult:
    """Read one spine crop (any rotation)."""
    reading, provenance = await _read(
        SPINE_TASK,
        crop,
        model,
        SpineReading,
        media_type=media_type,
        output_mode=output_mode,
        hints=hints,
    )
    return SpineResult(reading=reading, provenance=provenance)


async def read_strips(
    sheet: bytes,
    model: Model,
    *,
    media_type: str = "image/jpeg",
    output_mode: OutputMode = OutputMode.TOOL,
    hints: str | None = None,
) -> StripsResult:
    """Second look: read a sheet of numbered, straightened, enlarged spines."""
    reading, provenance = await _read(
        STRIPS_TASK,
        sheet,
        model,
        StripSheetReading,
        media_type=media_type,
        output_mode=output_mode,
        hints=hints,
    )
    return StripsResult(reading=reading, provenance=provenance)
