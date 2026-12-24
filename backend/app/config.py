from pydantic import model_validator
from pydantic_settings import BaseSettings
from functools import lru_cache


DEFAULT_SECRET_KEY = "your-secret-key-change-this-in-production"


class Settings(BaseSettings):
    # Database
    # Default to SQLite for local development, PostgreSQL for Docker production
    database_url: str = "sqlite:///./sock_graveyard.db"
    
    # Security
    secret_key: str = DEFAULT_SECRET_KEY
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24  # 24 hours
    refresh_token_expire_days: int = 90  # 90 days
    
    # Google OAuth
    google_client_id: str = "458929815388-10a0rbli2n82gr61elor6eg3m83ncs23.apps.googleusercontent.com"
    google_android_client_id: str = "458929815388-ar26q0t2mmqi5r70g8scikncrjri4mei.apps.googleusercontent.com"
    
    # CORS
    cors_origins: list[str] = [
        "https://socks.arnodece.com", 
        "http://localhost", 
        "http://localhost:19006",
        "http://192.168.0.148:19006",  # Local network access for mobile dev
        "http://localhost:8081",        # Expo dev server
        "http://192.168.0.148:8081",   # Expo dev server on network
    ]
    
    # Storage
    upload_dir: str = "./uploads"
    max_upload_bytes: int = 20 * 1024 * 1024
    max_image_pixels: int = 50_000_000  # refuse decompression bombs
    max_socks_per_user: int = 2000
    
    # Model
    embedding_dim: int = 1280  # EfficientNet-B0 output dimension
    
    # Observability
    otlp_endpoint: str = "http://localhost:4318/v1/traces"  # OTLP HTTP endpoint for traces
    service_name: str = "sock-graveyard-backend"
    environment: str = "development"
    enable_tracing: bool = False
    
    @model_validator(mode="after")
    def require_real_secret_in_production(self):
        """The default key is public on GitHub: anyone could sign in as anyone with it."""
        if self.environment != "development" and (
            self.secret_key.startswith("your-secret-key") or len(self.secret_key) < 32
        ):
            raise ValueError("SECRET_KEY must be set to a random value of at least 32 characters")
        return self

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings():
    return Settings()
