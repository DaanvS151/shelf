from fastapi.testclient import TestClient

from shelf.api.main import app


def test_health():
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_models_lists_chains(monkeypatch):
    monkeypatch.setenv("SHELF_MODELS_CONFIG", "config/models.example.yaml")
    body = TestClient(app).get("/models").json()
    assert body["spine_reader"].startswith("local-qwen")
