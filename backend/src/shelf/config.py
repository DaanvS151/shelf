"""Settings from environment variables (prefix SHELF_) or a .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SHELF_", env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://shelf:shelf@localhost:5432/shelf"
    models_config: str = "config/models.yaml"
    storage_dir: str = "data/storage"
    app_dir: str = "../app/dist"  # the built web app, served by the API
    model_cache_dir: str | None = None  # development only: record and replay model answers
    # Your e-mail address, if you want: it goes along with questions to Open Library, which
    # then answers three times as many of them per second.
    contact: str | None = None
    run_jobs: bool = True  # process scans inside the API process
    job_concurrency: int = 6
    sharpen: bool = True  # make spines sharper than their photo; some seconds of work for each
    # Optional voice server (OpenAI-compatible, e.g. Speaches or Kokoro-FastAPI). Without
    # one the app uses the phone's own voices. Leave the hearing model empty if it only speaks.
    voice_url: str | None = None  # "http://voice:8000/v1"
    hearing_model: str = "Systran/faster-distil-whisper-large-v3"
    speaking_model: str = "speaches-ai/Kokoro-82M-v1.0-ONNX"
    speaking_voice: str = "bf_emma"


def get_settings() -> Settings:
    return Settings()
