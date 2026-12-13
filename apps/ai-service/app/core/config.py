from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    port: int = 8000
    environment: str = "development"
    redis_url: str = "redis://localhost:6379"
    cors_origin: str = "http://localhost:3000"
    version: str = "0.1.0"
    builtwith_api_key: str | None = None


settings = Settings()
