import os
from dotenv import load_dotenv
from pydantic_settings import BaseSettings

# Load .env from project root or backend directory if present
_app_dir = os.path.dirname(os.path.abspath(__file__))
_backend_dir = os.path.dirname(_app_dir)
_root_dir = os.path.dirname(_backend_dir)
load_dotenv(os.path.join(_root_dir, ".env"))
load_dotenv(os.path.join(_backend_dir, ".env"))


class Settings(BaseSettings):
    PROJECT_NAME: str = "DevSecOps E-Commerce AI Support"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-devsecops-key-change-in-production-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 1 day

    # Database: Default to SQLite for zero-setup local dev/test, PostgreSQL in Docker
    BASE_DIR: str = _backend_dir
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{os.path.join(_backend_dir, 'support.db')}"
    )

    # LLM Settings (Uses Groq ChatGroq API when GROQ_API_KEY is configured)
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "groq")  # "groq", "auto", "mock"
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

    # Business Rules
    MAX_AUTO_REFUND_AMOUNT: float = 5000.0  # In INR: <= 5000 auto-approved, > 5000 escalated
    DEFAULT_RETURN_WINDOW_DAYS: int = 14

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"


settings = Settings()
