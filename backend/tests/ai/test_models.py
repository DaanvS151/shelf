from pathlib import Path

import httpx
import pytest
from pydantic_ai.models.fallback import FallbackModel
from pydantic_ai.models.openrouter import OpenRouterModel

from shelf.ai.models import (
    LocalModelUnavailable,
    ModelRouter,
    ModelsConfig,
    Role,
    WhenLocalDown,
)

EXAMPLE = Path(__file__).resolve().parents[2] / "config" / "models.example.yaml"
ENV = {"OPENROUTER_API_KEY": "test-key", "STRATA_API_KEY": "local-key"}


def client(local_up: bool) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        if not local_up:
            raise httpx.ConnectError("refused", request=request)
        return httpx.Response(200, json={"data": [{"id": "qwen4-35b-a3b"}]})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_example_config_loads():
    config = ModelsConfig.load(EXAMPLE)
    assert config.roles[Role.SPINE_READER].chain == ["local-qwen", "muse-ember"]
    assert config.endpoints["local-qwen"].local is True


def test_unknown_endpoint_is_rejected():
    with pytest.raises(ValueError, match="unknown endpoints"):
        ModelsConfig.model_validate(
            {
                "endpoints": {"a": {"kind": "openrouter", "model": "x"}},
                "roles": {"verifier": {"chain": ["a", "missing"]}},
            }
        ).check()


async def test_local_up_gives_fallback_chain():
    router = ModelRouter(ModelsConfig.load(EXAMPLE), env=ENV, http_client=client(True))
    model = await router.model_for(Role.SPINE_READER)
    assert isinstance(model, FallbackModel)
    assert len(model.models) == 2


async def test_local_down_skips_straight_to_cloud():
    router = ModelRouter(ModelsConfig.load(EXAMPLE), env=ENV, http_client=client(False))
    model = await router.model_for(Role.SPINE_READER)
    assert isinstance(model, OpenRouterModel)
    assert model.model_name == "meta/muse-ember-1.1:free"


async def test_wait_policy_raises_when_local_down():
    config = ModelsConfig.load(EXAMPLE)
    config.roles[Role.VERIFIER].when_local_down = WhenLocalDown.WAIT
    router = ModelRouter(config, env=ENV, http_client=client(False))
    with pytest.raises(LocalModelUnavailable):
        await router.model_for(Role.VERIFIER)


async def test_health_is_cached():
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(200, json={"data": []})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    router = ModelRouter(ModelsConfig.load(EXAMPLE), env=ENV, http_client=http)
    await router.model_for(Role.SPINE_READER)
    await router.model_for(Role.VERIFIER)
    assert calls == 1


def test_describe_chain():
    router = ModelRouter(ModelsConfig.load(EXAMPLE), env=ENV)
    assert router.describe(Role.SPINE_READER) == (
        "local-qwen (qwen4-35b-a3b) -> muse-ember (meta/muse-ember-1.1:free)"
    )
