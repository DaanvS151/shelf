"""Model endpoints, roles and fallback.

Configuration lives in a YAML file (see ``config/models.example.yaml``)::

    endpoints:
      local-qwen:
        kind: openai_compatible        # Strata, vLLM, llama.cpp, Ollama, Open WebUI...
        base_url: http://strata:8080/v1
        model: qwen4-35b-a3b
        api_key_env: STRATA_API_KEY
        local: true                    # health-checked; skipped instantly when down
      muse-ember:
        kind: openrouter
        model: meta/muse-ember-1.1
        api_key_env: OPENROUTER_API_KEY
    allowed_cloud_models: [meta/muse-ember-1.1]   # anything else is refused
    roles:
      spine_reader: {chain: [local-qwen, muse-ember], when_local_down: fallback}
      verifier:     {chain: [local-qwen, muse-ember], when_local_down: fallback}
    web_search:                        # optional: a service that searches the web (ai/web.py)
      url: http://search-host:8091
      token_env: WEB_SEARCH_TOKEN

Secrets are never in the file: each endpoint names the environment variable holding its key.
"""

from __future__ import annotations

import logging
import os
import time
from enum import StrEnum
from pathlib import Path
from typing import Any

import httpx
import yaml
from pydantic import BaseModel, Field, field_validator
from pydantic_ai.exceptions import (
    AgentRunError,
    ContentFilterError,
    FallbackExceptionGroup,
    ModelAPIError,
    OutputTokenLimitExceeded,
)
from pydantic_ai.models import Model
from pydantic_ai.models.fallback import FallbackModel
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.models.openrouter import OpenRouterModel
from pydantic_ai.native_tools import WebSearchTool
from pydantic_ai.providers.openai import OpenAIProvider
from pydantic_ai.providers.openrouter import OpenRouterProvider

logger = logging.getLogger(__name__)


class EndpointKind(StrEnum):
    OPENAI_COMPATIBLE = "openai_compatible"
    OPENROUTER = "openrouter"


class Role(StrEnum):
    SPINE_READER = "spine_reader"
    DETECTOR = "detector"
    VERIFIER = "verifier"
    DETECTIVE = "detective"  # optional: looks again at spines nobody could name
    LIBRARIAN = "librarian"
    SLIPS = "slips"  # optional: writes the slips of paper in books
    POPUPS = "popups"  # optional: thinks up the scenes of the pop-up books


class WhenLocalDown(StrEnum):
    FALLBACK = "fallback"  # use the next endpoint in the chain right away
    WAIT = "wait"  # raise LocalModelUnavailable so the job can be retried later


class Pace(StrEnum):
    BRISK = "brisk"  # a typed question
    INSTANT = "instant"  # a spoken one: a second of silence is long


# How many seconds a model gets before the next one in the chain is asked. Settings of an
# endpoint go before these.
PATIENCE: dict[Pace | None, dict[str, Any]] = {
    None: {"request_timeout": 240},  # a full shelf takes a slow model a few minutes
    Pace.BRISK: {"request_timeout": 120, "first_event_timeout": 30},
    Pace.INSTANT: {"request_timeout": 60, "first_event_timeout": 15},
}
# A refusal, or an answer that broke off, is as useless as an error.
NEXT_MODEL_AFTER = (ModelAPIError, OutputTokenLimitExceeded, ContentFilterError)


class OutputMode(StrEnum):
    TOOL = "tool"  # structured output via tool calling (default)
    NATIVE = "native"  # provider JSON-schema mode
    PROMPTED = "prompted"  # schema in the prompt, parsed from text (weakest servers)


class Endpoint(BaseModel):
    kind: EndpointKind
    model: str
    base_url: str | None = None
    api_key_env: str | None = None
    local: bool = False
    settings: dict[str, Any] = Field(default_factory=dict)  # temperature, max_tokens, extra_body
    # How to make this model think less when somebody is waiting; every server has its own switch.
    paces: dict[Pace, dict[str, Any]] = Field(default_factory=dict)
    # Some endpoints can search the web themselves. That may cost extra, so only when asked for,
    # and only when there is no search service (``ModelsConfig.web_search``).
    web_search: bool = False


class RoleConfig(BaseModel):
    chain: list[str] = Field(min_length=1)
    when_local_down: WhenLocalDown = WhenLocalDown.FALLBACK
    output_mode: OutputMode = OutputMode.TOOL


class WebSearchConfig(BaseModel):
    """A service that searches the web, for whatever model there is (see ``shelf.ai.web``)."""

    url: str = Field(pattern=r"^https?://[^/\s]")
    token_env: str | None = None


class ModelsConfig(BaseModel):
    endpoints: dict[str, Endpoint]
    roles: dict[Role, RoleConfig]
    # Spending guard: cloud models must be listed here by exact id or loading fails. Nothing
    # can be billed to the OpenRouter key by editing a role or passing another model name.
    allowed_cloud_models: list[str] = Field(default_factory=list)
    web_search: WebSearchConfig | None = None

    @field_validator("web_search", mode="before")
    @classmethod
    def _none_without_an_address(cls, given: Any) -> Any:
        """In docker-compose.yml it stands there always, and is empty until somebody fills it in."""
        return None if isinstance(given, dict) and not given.get("url") else given

    @classmethod
    def load(cls, path: str | Path) -> ModelsConfig:
        data = yaml.safe_load(Path(path).read_text())
        config = cls.model_validate(data)
        config.check()
        return config

    def check(self) -> None:
        for role, rc in self.roles.items():
            missing = [name for name in rc.chain if name not in self.endpoints]
            if missing:
                raise ValueError(f"role {role} uses unknown endpoints: {missing}")
        for name, endpoint in self.endpoints.items():
            self.check_allowed(name, endpoint)

    def check_allowed(self, name: str, endpoint: Endpoint) -> None:
        cloud = (
            endpoint.kind == EndpointKind.OPENROUTER
            or not endpoint.local
            or "openrouter.ai" in (endpoint.base_url or "")
        )
        if cloud and endpoint.model not in self.allowed_cloud_models:
            raise ModelNotAllowed(
                f"endpoint {name}: cloud model {endpoint.model!r} is not in allowed_cloud_models"
            )


class ModelNotAllowed(ValueError):
    """A cloud model that the owner has not explicitly allowed."""


class LocalModelUnavailable(RuntimeError):
    """The role is configured to wait for its local model, and that model is down."""


# Everything that comes down to: no model could answer just now.
MODEL_TROUBLE = (AgentRunError, FallbackExceptionGroup, LocalModelUnavailable)


def build_endpoint_model(
    config: ModelsConfig,
    name: str,
    env: dict[str, str] | None = None,
    pace: Pace | None = None,
) -> Model:
    """Create the Pydantic AI model object for one configured endpoint.

    Takes the whole config on purpose: the spending guard is checked here as well, so no
    code path can build a cloud model that isn't on the allowed list.
    """
    endpoint = config.endpoints[name]
    config.check_allowed(name, endpoint)
    env = dict(os.environ) if env is None else env
    api_key = env.get(endpoint.api_key_env) if endpoint.api_key_env else None
    paced = endpoint.paces.get(pace, {}) if pace else {}
    settings = {**PATIENCE[pace], **endpoint.settings, **paced}
    if endpoint.kind == EndpointKind.OPENAI_COMPATIBLE:
        if not endpoint.base_url:
            raise ValueError("openai_compatible endpoints need a base_url")
        provider = OpenAIProvider(base_url=endpoint.base_url, api_key=api_key or "not-needed")
        return OpenAIChatModel(endpoint.model, provider=provider, settings=settings)
    if endpoint.kind == EndpointKind.OPENROUTER:
        provider = OpenRouterProvider(
            api_key=api_key,
            base_url=endpoint.base_url,
            app_title="Shelf home library",
        )
        return OpenRouterModel(endpoint.model, provider=provider, settings=settings)
    raise ValueError(f"unsupported endpoint kind {endpoint.kind}")


class HealthCache:
    """Remembers whether local endpoints answered recently, so callers never wait on a dead one."""

    def __init__(self, ttl_seconds: float = 30.0, timeout_seconds: float = 2.0) -> None:
        self.ttl = ttl_seconds
        self.timeout = timeout_seconds
        self._seen: dict[str, tuple[float, bool]] = {}

    async def is_up(self, name: str, endpoint: Endpoint, client: httpx.AsyncClient) -> bool:
        cached = self._seen.get(name)
        now = time.monotonic()
        if cached and now - cached[0] < self.ttl:
            return cached[1]
        ok = await probe(endpoint, client, self.timeout)
        self._seen[name] = (now, ok)
        return ok


async def probe(endpoint: Endpoint, client: httpx.AsyncClient, timeout: float = 2.0) -> bool:
    """True if the endpoint's /models listing answers. Only meaningful for local endpoints."""
    if not endpoint.base_url:
        return True
    url = endpoint.base_url.rstrip("/") + "/models"
    try:
        response = await client.get(url, timeout=timeout)
    except httpx.HTTPError:
        return False
    return response.status_code < 500


class ModelRouter:
    """Builds the model for a role from healthy endpoints, in chain order."""

    def __init__(
        self,
        config: ModelsConfig,
        *,
        env: dict[str, str] | None = None,
        health: HealthCache | None = None,
        http_client: httpx.AsyncClient | None = None,
        replay_dir: str | Path | None = None,
    ) -> None:
        self.replay_dir = replay_dir  # development only: record and replay answers
        self.config = config
        self.env = env
        self.health = health or HealthCache()
        self._client = http_client

    def role_config(self, role: Role) -> RoleConfig:
        return self.config.roles[role]

    async def model_for(self, role: Role, pace: Pace | None = None) -> Model:
        """The model to use for ``role`` right now, at the given pace.

        Local endpoints that don't answer are skipped (or, for roles configured to wait,
        ``LocalModelUnavailable`` is raised). Remaining endpoints are wrapped in a
        FallbackModel so a failure mid-request still falls through to the next one.
        """
        names = await self._available(role)
        if not names:
            raise LocalModelUnavailable(f"no endpoint available for role {role}")
        return self._chain([build_endpoint_model(self.config, n, self.env, pace) for n in names])

    async def searcher_for(self, role: Role, pace: Pace | None = None) -> Model | None:
        """The model to look something up on the web with; None when there is none.

        With a search service that is any model of the role. Without one it has to be an endpoint
        that can search the web itself. A role that waits for its local model stays at home, so it
        doesn't go to the cloud for this either.
        """
        rc, endpoints = self.config.roles[role], self.config.endpoints
        try:
            if self.config.web_search:
                return await self.model_for(role, pace)
            names = await self._available(role)
        except LocalModelUnavailable:
            return None
        if rc.when_local_down == WhenLocalDown.WAIT and any(endpoints[n].local for n in rc.chain):
            names = [n for n in names if endpoints[n].local]
        models = [
            build_endpoint_model(self.config, n, self.env, pace)
            for n in names
            if endpoints[n].web_search
        ]
        able = [m for m in models if WebSearchTool in m.profile.get("supported_native_tools", ())]
        return self._chain(able) if able else None

    async def _available(self, role: Role) -> list[str]:
        """The endpoints of a role that can be asked right now, in chain order."""
        rc = self.config.roles[role]
        names: list[str] = []
        env = os.environ if self.env is None else self.env
        client = self._client or httpx.AsyncClient()
        try:
            for name in rc.chain:
                endpoint = self.config.endpoints[name]
                if endpoint.local and not await self.health.is_up(name, endpoint, client):
                    if rc.when_local_down == WhenLocalDown.WAIT:
                        raise LocalModelUnavailable(f"{name} is not answering")
                    continue
                if (
                    not endpoint.local
                    and endpoint.api_key_env
                    and not env.get(endpoint.api_key_env)
                ):
                    logger.info("%s is skipped: %s is not set", name, endpoint.api_key_env)
                    continue
                names.append(name)
        finally:
            if self._client is None:
                await client.aclose()
        return names

    def _chain(self, models: list[Model]) -> Model:
        model = models[0]
        if len(models) > 1:
            model = FallbackModel(*models, fallback_on=NEXT_MODEL_AFTER)
        if self.replay_dir:
            from shelf.ai.replay import ReplayModel

            return ReplayModel(model, self.replay_dir)
        return model

    def describe(self, role: Role) -> str:
        """Human-readable chain, e.g. 'local-qwen (qwen4-35b-a3b) -> muse-ember (...)'."""
        rc = self.config.roles[role]
        return " -> ".join(f"{n} ({self.config.endpoints[n].model})" for n in rc.chain)
