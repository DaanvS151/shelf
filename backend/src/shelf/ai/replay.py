"""Record and replay model answers, for development and tests.

The same question to the same model gives the stored answer, so re-running a seed or a test
costs nothing and gives the same result every time. Never used in normal operation: it is
only active when ``SHELF_MODEL_CACHE_DIR`` is set.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from pydantic_ai import ModelMessage, ModelMessagesTypeAdapter, ModelResponse
from pydantic_ai.models import Model, ModelRequestParameters
from pydantic_ai.models.wrapper import WrapperModel
from pydantic_ai.settings import ModelSettings

_VOLATILE = {"timestamp", "run_id", "conversation_id", "provider_response_id", "provider_details"}


class ReplayMiss(LookupError):
    """Replay-only mode met a question nobody has asked before."""


def _stable(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _stable(v) for k, v in value.items() if k not in _VOLATILE}
    if isinstance(value, list):
        return [_stable(v) for v in value]
    if isinstance(value, str) and len(value) > 2000:
        return hashlib.sha256(value.encode()).hexdigest()  # images, as base64
    return value


class ReplayModel(WrapperModel):
    def __init__(self, wrapped: Model, folder: str | Path, *, offline: bool = False) -> None:
        super().__init__(wrapped)
        self.folder = Path(folder)
        self.offline = offline

    def _path(self, messages: list[ModelMessage], params: ModelRequestParameters) -> Path:
        tools = [
            [t.name, t.description, t.parameters_json_schema]
            for t in [*params.function_tools, *params.output_tools]
        ]
        question = {
            "model": self.wrapped.model_name,
            "messages": _stable(ModelMessagesTypeAdapter.dump_python(messages, mode="json")),
            "tools": tools,
        }
        text = json.dumps(question, sort_keys=True, ensure_ascii=False)
        return self.folder / f"{hashlib.sha256(text.encode()).hexdigest()[:32]}.json"

    async def request(
        self,
        messages: list[ModelMessage],
        model_settings: ModelSettings | None,
        model_request_parameters: ModelRequestParameters,
    ) -> ModelResponse:
        path = self._path(messages, model_request_parameters)
        if path.exists():
            (stored,) = ModelMessagesTypeAdapter.validate_json(path.read_bytes())
            assert isinstance(stored, ModelResponse)
            return stored
        if self.offline:
            raise ReplayMiss(f"no recorded answer {path.name}")
        response = await self.wrapped.request(messages, model_settings, model_request_parameters)
        self.folder.mkdir(parents=True, exist_ok=True)
        path.write_bytes(ModelMessagesTypeAdapter.dump_json([response], indent=1))
        return response

    @asynccontextmanager
    async def request_stream(self, *args: Any, **kwargs: Any) -> AsyncIterator[Any]:
        async with self.wrapped.request_stream(*args, **kwargs) as stream:
            yield stream
