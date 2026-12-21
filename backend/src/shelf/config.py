"""Settings from environment variables (prefix SHELF_) or a .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SHELF_", env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://shelf:shelf@localhost:5432/shelf"
    models_config: str = "config/models.yaml"
    storage_dir: str = "data/storage"


def get_settings() -> Settings:
    return Settings()
