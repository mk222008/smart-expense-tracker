from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Locate backend/.env no matter where the server is started from
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    """Application settings, loaded from the .env file or environment."""

    ENVIRONMENT: str = "development"  # set to "production" when deployed

    # Either give DATABASE_URL (hosting providers do), or the DB_* parts
    DATABASE_URL: str | None = None
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "expense_tracker"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = ""

    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # One address, or several separated by commas
    FRONTEND_URL: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=str(ENV_FILE), extra="ignore")

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.FRONTEND_URL.split(",") if o.strip()]
        if not self.is_production:
            origins.append("http://127.0.0.1:5173")
        return origins

    @model_validator(mode="after")
    def check_settings(self):
        if not self.DATABASE_URL and not self.DB_PASSWORD:
            raise ValueError("Set DATABASE_URL, or DB_PASSWORD with the DB_* settings")
        if self.is_production and len(self.SECRET_KEY) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters in production")
        return self


settings = Settings()