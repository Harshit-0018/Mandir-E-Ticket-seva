from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. The service uses a read-only DB role plus write access to its output tables."""

    model_config = SettingsConfigDict(env_prefix="MDS_INTEL_", env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str | None = None
