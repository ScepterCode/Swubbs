from pydantic_settings import BaseSettings
from typing import List
import os
from dotenv import load_dotenv
import secrets

# Load environment variables from .env file
load_dotenv()

class Settings(BaseSettings):
    # Environment
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    
    # API Configuration
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "Swubs API"
    
    # CORS Configuration
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3006",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3006",
    ]
    
    ALLOWED_HOSTS: List[str] = [
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
    ]
    
    # Supabase Configuration
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_KEY", "")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
    
    # JWT Configuration - Use secure defaults
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY") or secrets.token_urlsafe(32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    
    # Security Configuration
    CSRF_SECRET_KEY: str = os.getenv("CSRF_SECRET_KEY") or secrets.token_urlsafe(32)
    ENCRYPTION_KEY: str = os.getenv("ENCRYPTION_KEY") or secrets.token_urlsafe(32)
    
    # PIN Security Configuration
    PIN_HASH_ITERATIONS: int = int(os.getenv("PIN_HASH_ITERATIONS", "100000"))
    PIN_SALT_LENGTH: int = int(os.getenv("PIN_SALT_LENGTH", "32"))
    
    # Rate Limiting Configuration
    RATE_LIMIT_ENABLED: bool = os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"
    RATE_LIMIT_STORAGE: str = os.getenv("RATE_LIMIT_STORAGE", "memory")  # memory, redis
    
    # Security Headers Configuration
    SECURITY_HEADERS_ENABLED: bool = os.getenv("SECURITY_HEADERS_ENABLED", "true").lower() == "true"
    HSTS_MAX_AGE: int = int(os.getenv("HSTS_MAX_AGE", "31536000"))  # 1 year
    
    # Audit Logging Configuration
    AUDIT_LOG_ENABLED: bool = os.getenv("AUDIT_LOG_ENABLED", "true").lower() == "true"
    AUDIT_LOG_RETENTION_DAYS: int = int(os.getenv("AUDIT_LOG_RETENTION_DAYS", "365"))
    
    # SMS Configuration (Twilio)
    TWILIO_ACCOUNT_SID: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    TWILIO_AUTH_TOKEN: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    TWILIO_PHONE_NUMBER: str = os.getenv("TWILIO_PHONE_NUMBER", "")
    
    # Email Configuration
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    FROM_EMAIL: str = os.getenv("FROM_EMAIL", "noreply@swubs.com")
    FROM_NAME: str = os.getenv("FROM_NAME", "Swubs")
    APP_URL: str = os.getenv("APP_URL", "http://localhost:3005")
    
    # Crypto API Configuration
    CRYPTO_API_KEY: str = os.getenv("CRYPTO_API_KEY", "")
    CRYPTO_API_BASE_URL: str = os.getenv("CRYPTO_API_BASE_URL", "")
    
    # Database Configuration
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    DATABASE_POOL_SIZE: int = int(os.getenv("DATABASE_POOL_SIZE", "10"))
    DATABASE_MAX_OVERFLOW: int = int(os.getenv("DATABASE_MAX_OVERFLOW", "20"))
    
    # Redis Configuration (for caching and rate limiting)
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")
    REDIS_PASSWORD: str = os.getenv("REDIS_PASSWORD", "")
    
    # Feature Flags
    ENABLE_CRYPTO_SWAPS: bool = os.getenv("ENABLE_CRYPTO_SWAPS", "true").lower() == "true"
    ENABLE_REFERRAL_SYSTEM: bool = os.getenv("ENABLE_REFERRAL_SYSTEM", "true").lower() == "true"
    ENABLE_MARKETPLACE: bool = os.getenv("ENABLE_MARKETPLACE", "true").lower() == "true"
    ENABLE_NOTIFICATIONS: bool = os.getenv("ENABLE_NOTIFICATIONS", "true").lower() == "true"
    
    # Logging Configuration
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FORMAT: str = os.getenv("LOG_FORMAT", "json")
    
    # Performance Configuration
    MAX_CONCURRENT_REQUESTS: int = int(os.getenv("MAX_CONCURRENT_REQUESTS", "100"))
    REQUEST_TIMEOUT: int = int(os.getenv("REQUEST_TIMEOUT", "30"))
    
    # Development Configuration
    SKIP_VALIDATION: bool = os.getenv("SKIP_VALIDATION", "false").lower() == "true"
    
    # File Upload Configuration
    MAX_FILE_SIZE: int = int(os.getenv("MAX_FILE_SIZE", "10485760"))  # 10MB
    ALLOWED_FILE_TYPES: List[str] = ["image/jpeg", "image/png", "image/webp"]
    
    # Monitoring and Logging
    SENTRY_DSN: str = os.getenv("SENTRY_DSN", "")
    
    def validate_required_settings(self) -> List[str]:
        """Validate that required settings are present"""
        missing = []
        
        if not self.SUPABASE_URL:
            missing.append("SUPABASE_URL")
        
        if not self.SUPABASE_SERVICE_KEY:
            missing.append("SUPABASE_SERVICE_KEY")
        
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 32:
                missing.append("JWT_SECRET_KEY (must be at least 32 characters)")
            
            if not self.CSRF_SECRET_KEY or len(self.CSRF_SECRET_KEY) < 32:
                missing.append("CSRF_SECRET_KEY (must be at least 32 characters)")
            
            if not self.ENCRYPTION_KEY or len(self.ENCRYPTION_KEY) < 32:
                missing.append("ENCRYPTION_KEY (must be at least 32 characters)")
        
        return missing
    
    def is_production(self) -> bool:
        """Check if running in production"""
        return self.ENVIRONMENT.lower() == "production"
    
    def is_development(self) -> bool:
        """Check if running in development"""
        return self.ENVIRONMENT.lower() == "development"
    
    def get_cors_origins(self) -> List[str]:
        """Get CORS origins based on environment"""
        if self.is_production():
            # In production, only allow specific domains
            return [
                "https://swubs.app",
                "https://www.swubs.app",
                "https://app.swubs.com"
            ]
        return self.ALLOWED_ORIGINS
    
    class Config:
        env_file = ".env"
        case_sensitive = True

# Create settings instance
settings = Settings()

# Validate required settings on startup (only if not skipping validation)
if not settings.SKIP_VALIDATION:
    missing_settings = settings.validate_required_settings()
    if missing_settings:
        raise ValueError(f"Missing required environment variables: {', '.join(missing_settings)}")

# Security warnings for development
if settings.is_development():
    import warnings
    
    if settings.JWT_SECRET_KEY == "your-secret-key-change-in-production":
        warnings.warn("Using default JWT secret key in development. Change for production!")
    
    if not settings.RATE_LIMIT_ENABLED:
        warnings.warn("Rate limiting is disabled. Enable for production!")