import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "DevSecOps E-Commerce AI Support"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-devsecops-key-change-in-production-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 1 day

    # Database: Default to SQLite for zero-setup local dev/test, PostgreSQL in Docker
    BASE_DIR: str = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'support.db')}")

    # LLM Settings
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "mock")  # "mock", "gemini", "openai"
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

    # Business Rules
    MAX_AUTO_REFUND_AMOUNT: float = 5000.0  # In INR: <= 5000 auto-approved, > 5000 escalated
    DEFAULT_RETURN_WINDOW_DAYS: int = 14

    class Config:
        case_sensitive = True
        env_file = ".env"

settings = Settings()
