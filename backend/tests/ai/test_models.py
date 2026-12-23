from pathlib import Path

import httpx
import pytest
from pydantic_ai.models.fallback import FallbackModel
from pydantic_ai.models.openrouter import OpenRouterModel

from shelf.ai.models import (
    LocalModelUnavailable,
    ModelNotAllowed,
    ModelRouter,
    ModelsConfig,
    Role,
    WhenLocalDown,
    build_endpoint_model,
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
                "allowed_cloud_models": ["x"],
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
    assert model.model_name == "meta/muse-ember-1.1"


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


async def test_the_web_is_only_searched_by_an_endpoint_that_can_and_may():
    config = ModelsConfig.load(EXAMPLE)
    router = ModelRouter(config, env=ENV, http_client=client(True))
    assert await router.searcher_for(Role.LIBRARIAN) is None
    for endpoint in config.endpoints.values():
        endpoint.web_search = True
    model = await router.searcher_for(Role.LIBRARIAN)
    assert isinstance(model, OpenRouterModel)  # not the one at home, which has no such tool


async def test_nobody_searches_without_a_key_or_when_the_role_stays_at_home():
    config = ModelsConfig.load(EXAMPLE)
    for endpoint in config.endpoints.values():
        endpoint.web_search = True
    no_key = ModelRouter(config, env={}, http_client=client(True))
    assert await no_key.searcher_for(Role.LIBRARIAN) is None
    nobody = ModelRouter(config, env={}, http_client=client(False))
    assert await nobody.searcher_for(Role.LIBRARIAN) is None
    config.roles[Role.LIBRARIAN].when_local_down = WhenLocalDown.WAIT
    for up in (True, False):
        router = ModelRouter(config, env=ENV, http_client=client(up))
        assert await router.searcher_for(Role.LIBRARIAN) is None


def test_describe_chain():
    router = ModelRouter(ModelsConfig.load(EXAMPLE), env=ENV)
    assert router.describe(Role.SPINE_READER) == (
        "local-qwen (qwen4-35b-a3b) -> muse-ember (meta/muse-ember-1.1)"
    )


def test_cloud_models_must_be_allowed_explicitly():
    config = ModelsConfig.load(EXAMPLE)
    config.endpoints["muse-ember"].model = "some/expensive-model"
    with pytest.raises(ModelNotAllowed, match="expensive-model"):
        config.check()
    config.allowed_cloud_models = []
    config.endpoints["muse-ember"].model = "meta/muse-ember-1.1"
    with pytest.raises(ModelNotAllowed):
        config.check()


def test_guard_also_applies_when_a_model_is_built_directly():
    config = ModelsConfig.load(EXAMPLE)
    config.endpoints["muse-ember"].model = "some/expensive-model"
    with pytest.raises(ModelNotAllowed):
        build_endpoint_model(config, "muse-ember", ENV)


def test_guard_covers_openai_compatible_endpoints_that_are_not_local():
    config = ModelsConfig.load(EXAMPLE)
    sneaky = config.endpoints["local-qwen"]
    sneaky.model, sneaky.base_url = "some/expensive-model", "https://openrouter.ai/api/v1"
    with pytest.raises(ModelNotAllowed):
        build_endpoint_model(config, "local-qwen", ENV)
    sneaky.local, sneaky.base_url = False, "https://api.example.com/v1"
    with pytest.raises(ModelNotAllowed):
        build_endpoint_model(config, "local-qwen", ENV)
