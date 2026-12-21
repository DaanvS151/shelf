"""HTTP API. Only health and model status so far; library endpoints come next."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI

from shelf import __version__
from shelf.ai.models import ModelRouter, ModelsConfig, Role
from shelf.config import get_settings

app = FastAPI(title="Shelf", version=__version__)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": __version__}


@app.get("/models")
def models() -> dict[str, str]:
    """Configured model chain per role (no secrets)."""
    path = Path(get_settings().models_config)
    if not path.exists():
        return {"error": f"model config not found: {path}"}
    router = ModelRouter(ModelsConfig.load(path))
    return {role.value: router.describe(role) for role in Role if role in router.config.roles}
