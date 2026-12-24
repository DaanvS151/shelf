"""Settings from environment variables (prefix SHELF_) or a .env file."""

from pydantic import Field, SecretStr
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
    # A voice server that speaks like OpenAI's: our own (`shelf voices`) or another, whose voices
    # then carry the names of ours: nell, vimes. Without one the phone speaks.
    voice_url: str | None = None  # "http://voice:8000/v1"
    voice_key: SecretStr | None = None  # if it wants one
    speaking_model: str = "pocket-tts"
    speaking_voice: str = "nell"  # for whoever has no voice of their own
    hearing_model: str | None = None  # only if it can hear too; ours can't
    # For `shelf voices` itself.
    voice_model_dir: str = "data/pocket-tts"
    voice_clips_dir: str = "data/voices"  # clips of your own, which go before ours
    voice_threads: int = Field(2, ge=1)


def get_settings() -> Settings:
    return Settings()
