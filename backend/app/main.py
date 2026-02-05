from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from contextlib import asynccontextmanager
import asyncio
import logging
import uuid

from app.core.config import settings
from app.core.logging_config import setup_logging, RequestLoggingMiddleware
from app.core.exceptions import (
    SwubsException, swubs_exception_handler, http_exception_handler,
    validation_exception_handler, general_exception_handler
)
from app.core.security import SecurityHeadersMiddleware, RequestValidationMiddleware
from app.core.rate_limiting import cleanup_rate_limiter
from app.core.docs import TAGS_METADATA
from app.api.health import router as health_router
from app.api.auth import router as auth_router
from app.api.wallet import router as wallet_router
from app.api.escrow import router as escrow_router
from app.api.marketplace import router as marketplace_router
from app.api.referral import router as referral_router
from app.api.crypto import router as crypto_router

# Setup logging first
setup_logging()
logger = logging.getLogger("app.main")

# Background tasks
background_tasks = set()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager"""
    # Startup
    logger.info("Starting Swubs API...")
    logger.info(f"Environment: {settings.ENVIRONMENT}")
    logger.info(f"Features enabled: crypto_swaps={settings.ENABLE_CRYPTO_SWAPS}, "
               f"referrals={settings.ENABLE_REFERRAL_SYSTEM}, marketplace={settings.ENABLE_MARKETPLACE}")
    
    # Start background tasks
    cleanup_task = asyncio.create_task(cleanup_rate_limiter())
    background_tasks.add(cleanup_task)
    cleanup_task.add_done_callback(background_tasks.discard)
    
    logger.info("Swubs API started successfully")
    
    yield
    
    # Shutdown
    logger.info("Shutting down Swubs API...")
    
    # Cancel background tasks
    for task in background_tasks:
        task.cancel()
    
    # Wait for tasks to complete
    if background_tasks:
        await asyncio.gather(*background_tasks, return_exceptions=True)
    
    logger.info("Swubs API shutdown complete")

# Create FastAPI app instance
app = FastAPI(
    title="Swubs API",
    description="""
    Unified lifestyle super wallet API with secure payments, marketplace, and P2P transfers.
    
    ## Features
    
    * **Authentication**: Secure JWT-based authentication with phone/email support
    * **Wallet Management**: Real-time balance tracking and P2P transfers
    * **Escrow System**: Secure marketplace transactions with PIN protection
    * **Referral System**: Multi-level affiliate program with real-time commissions
    * **Cryptocurrency**: Swap between Swubs tokens and cryptocurrencies
    * **Real-time Updates**: Live notifications and balance synchronization
    * **Progressive Web App**: Offline support and mobile-first design
    
    ## Security
    
    * Row-level security policies
    * Rate limiting and CSRF protection
    * Comprehensive input validation
    * Audit logging for all transactions
    * Secure PIN hashing for escrow
    
    ## API Versioning
    
    All endpoints are versioned under `/api/v1/`
    """,
    version="1.0.0",
    contact={
        "name": "Swubs API Support",
        "email": "support@swubs.app",
    },
    license_info={
        "name": "MIT",
    },
    openapi_tags=TAGS_METADATA,
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None,
    redoc_url="/redoc" if settings.ENVIRONMENT != "production" else None,
    openapi_url="/openapi.json" if settings.ENVIRONMENT != "production" else None,
    lifespan=lifespan,
    # Add request ID generation
    dependencies=[]
)

# Add exception handlers (order matters - most specific first)
app.add_exception_handler(SwubsException, swubs_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)

# Add request logging middleware
app.add_middleware(RequestLoggingMiddleware)

# Add security middleware (order matters - add from innermost to outermost)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestValidationMiddleware, max_request_size=10 * 1024 * 1024)  # 10MB

# Configure CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    expose_headers=["X-RateLimit-Limit", "X-RateLimit-Window", "X-Request-ID"]
)

# Add trusted host middleware for security
if settings.is_production():
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=settings.ALLOWED_HOSTS,
    )

# Include routers with comprehensive tags and descriptions
app.include_router(
    health_router, 
    prefix="/api/v1", 
    tags=["Health & Monitoring"],
    responses={
        503: {"description": "Service unavailable"},
        200: {"description": "Service healthy"}
    }
)

app.include_router(
    auth_router, 
    prefix="/api/v1/auth", 
    tags=["Authentication"],
    responses={
        401: {"description": "Authentication failed"},
        403: {"description": "Access denied"}
    }
)

app.include_router(
    wallet_router, 
    prefix="/api/v1/wallet", 
    tags=["Wallet & Transfers"],
    responses={
        400: {"description": "Insufficient balance or invalid request"},
        404: {"description": "User or transaction not found"}
    }
)

app.include_router(
    escrow_router, 
    prefix="/api/v1/escrow", 
    tags=["Escrow & Secure Transactions"],
    responses={
        400: {"description": "Invalid PIN or escrow state"},
        404: {"description": "Escrow not found"}
    }
)

app.include_router(
    marketplace_router, 
    prefix="/api/v1/marketplace", 
    tags=["Marketplace & Products"],
    responses={
        404: {"description": "Product not found"},
        413: {"description": "File too large"}
    }
)

app.include_router(
    referral_router, 
    prefix="/api/v1/referrals", 
    tags=["Referrals & Affiliates"],
    responses={
        400: {"description": "Invalid referral code"},
        404: {"description": "Referral not found"}
    }
)

app.include_router(
    crypto_router, 
    prefix="/api/v1/crypto", 
    tags=["Cryptocurrency & Swaps"],
    responses={
        503: {"description": "External crypto service unavailable"},
        400: {"description": "Invalid swap parameters"}
    }
)

@app.get("/", 
         summary="API Root", 
         description="Get API information and status",
         tags=["General"])
async def root():
    """Root endpoint with API information"""
    return {
        "message": "Welcome to Swubs API",
        "version": "1.0.0",
        "status": "running",
        "environment": settings.ENVIRONMENT,
        "features": {
            "crypto_swaps": settings.ENABLE_CRYPTO_SWAPS,
            "referral_system": settings.ENABLE_REFERRAL_SYSTEM,
            "marketplace": settings.ENABLE_MARKETPLACE
        },
        "documentation": {
            "swagger_ui": "/docs" if settings.ENVIRONMENT != "production" else "disabled in production",
            "redoc": "/redoc" if settings.ENVIRONMENT != "production" else "disabled in production",
            "openapi_spec": "/openapi.json" if settings.ENVIRONMENT != "production" else "disabled in production"
        },
        "endpoints": {
            "health": "/api/v1/health",
            "detailed_health": "/api/v1/health/detailed",
            "metrics": "/api/v1/metrics"
        }
    }

@app.get("/api", 
         summary="API Version Info", 
         description="Get API version information",
         tags=["General"])
async def api_info():
    """API version information"""
    return {
        "api_version": "v1",
        "service": "Swubs API",
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT,
        "base_url": "/api/v1"
    }

# Add middleware to generate request IDs
@app.middleware("http")
async def add_request_id(request, call_next):
    """Add unique request ID to each request"""
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    
    return response

if __name__ == "__main__":
    import uvicorn
    
    # Configure uvicorn logging
    log_config = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "default": {
                "format": "%(asctime)s [%(levelname)s] %(name)s: %(message)s",
            },
        },
        "handlers": {
            "default": {
                "formatter": "default",
                "class": "logging.StreamHandler",
                "stream": "ext://sys.stdout",
            },
        },
        "root": {
            "level": "INFO",
            "handlers": ["default"],
        },
        "loggers": {
            "uvicorn": {"level": "INFO"},
            "uvicorn.error": {"level": "INFO"},
            "uvicorn.access": {"level": "INFO"},
        },
    }
    
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True if settings.ENVIRONMENT == "development" else False,
        log_level="info",
        log_config=log_config,
        access_log=True
    )