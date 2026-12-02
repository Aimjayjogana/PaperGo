"""Central configuration. All secrets come from environment variables."""
import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


def _db_url():
    # Render gives postgres://, SQLAlchemy needs postgresql://
    url = os.getenv("DATABASE_URL", "sqlite:///papergo_dev.db")  # sqlite = local dev fallback only
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


IS_PRODUCTION = os.getenv("APP_ENV", "").lower() == "production" or bool(os.getenv("RENDER"))

PLANS = {
    "small": {"name": "Small School", "amount": 10000},  # Naira per month
    "big": {"name": "Big School", "amount": 20000},
}
TRIAL_DAYS = 14
SUBSCRIPTION_DAYS = 30
TERMS = ["First Term", "Second Term", "Third Term"]
STARTER_CLASSES = {
    "Primary": [f"Primary {i}" for i in range(1, 7)],
    "Junior Secondary": [f"JSS {i}" for i in range(1, 4)],
    "Senior Secondary": [f"SSS {i}" for i in range(1, 4)],
    "Islamiyya": [f"Islamiyya {i}" for i in range(1, 7)],
}


class Config:
    SQLALCHEMY_DATABASE_URI = _db_url()
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY") or ("" if IS_PRODUCTION else "dev-only-secret-change-me-please-32chars")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=24)
    MAX_CONTENT_LENGTH = 55 * 1024 * 1024  # 10 images x 5MB + form data
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    AUTO_CREATE_TABLES = os.getenv("AUTO_CREATE_TABLES", "true").lower() == "true"
