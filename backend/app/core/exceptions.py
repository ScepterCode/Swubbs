from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
import logging
import traceback
from typing import Union
import uuid
from datetime import datetime

logger = logging.getLogger(__name__)

class SwubsException(Exception):
    """Base exception for Swubs application"""
    def __init__(self, message: str, error_code: str = None, details: dict = None):
        self.message = message
        self.error_code = error_code or "SWUBS_ERROR"
        self.details = details or {}
        super().__init__(self.message)

class ValidationError(SwubsException):
    """Validation error exception"""
    def __init__(self, message: str, field: str = None, details: dict = None):
        super().__init__(message, "VALIDATION_ERROR", details)
        self.field = field

class AuthenticationError(SwubsException):
    """Authentication error exception"""
    def __init__(self, message: str = "Authentication failed", details: dict = None):
        super().__init__(message, "AUTH_ERROR", details)

class AuthorizationError(SwubsException):
    """Authorization error exception"""
    def __init__(self, message: str = "Access denied", details: dict = None):
        super().__init__(message, "AUTHORIZATION_ERROR", details)

class InsufficientBalanceError(SwubsException):
    """Insufficient balance error"""
    def __init__(self, message: str = "Insufficient balance", available: float = None, required: float = None):
        details = {}
        if available is not None:
            details["available_balance"] = available
        if required is not None:
            details["required_amount"] = required
        super().__init__(message, "INSUFFICIENT_BALANCE", details)

class TransactionError(SwubsException):
    """Transaction processing error"""
    def __init__(self, message: str, transaction_id: str = None, details: dict = None):
        if transaction_id:
            details = details or {}
            details["transaction_id"] = transaction_id
        super().__init__(message, "TRANSACTION_ERROR", details)

class EscrowError(SwubsException):
    """Escrow processing error"""
    def __init__(self, message: str, escrow_id: str = None, details: dict = None):
        if escrow_id:
            details = details or {}
            details["escrow_id"] = escrow_id
        super().__init__(message, "ESCROW_ERROR", details)

class ReferralError(SwubsException):
    """Referral system error"""
    def __init__(self, message: str, referral_code: str = None, details: dict = None):
        if referral_code:
            details = details or {}
            details["referral_code"] = referral_code
        super().__init__(message, "REFERRAL_ERROR", details)

class ExternalServiceError(SwubsException):
    """External service error"""
    def __init__(self, message: str, service: str = None, details: dict = None):
        if service:
            details = details or {}
            details["service"] = service
        super().__init__(message, "EXTERNAL_SERVICE_ERROR", details)

class RateLimitError(SwubsException):
    """Rate limit exceeded error"""
    def __init__(self, message: str = "Rate limit exceeded", retry_after: int = None):
        details = {}
        if retry_after:
            details["retry_after"] = retry_after
        super().__init__(message, "RATE_LIMIT_ERROR", details)

def create_error_response(
    error_code: str,
    message: str,
    details: dict = None,
    request_id: str = None,
    status_code: int = 400
) -> dict:
    """Create standardized error response"""
    response = {
        "error": {
            "code": error_code,
            "message": message,
            "timestamp": datetime.utcnow().isoformat(),
        }
    }
    
    if details:
        response["error"]["details"] = details
    
    if request_id:
        response["error"]["request_id"] = request_id
    
    return response

async def swubs_exception_handler(request: Request, exc: SwubsException) -> JSONResponse:
    """Handle Swubs custom exceptions"""
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    
    # Log the error
    logger.error(
        f"SwubsException: {exc.error_code} - {exc.message}",
        extra={
            "request_id": request_id,
            "error_code": exc.error_code,
            "details": exc.details,
            "path": request.url.path,
            "method": request.method
        }
    )
    
    # Determine status code based on error type
    status_code_map = {
        "VALIDATION_ERROR": status.HTTP_400_BAD_REQUEST,
        "AUTH_ERROR": status.HTTP_401_UNAUTHORIZED,
        "AUTHORIZATION_ERROR": status.HTTP_403_FORBIDDEN,
        "INSUFFICIENT_BALANCE": status.HTTP_400_BAD_REQUEST,
        "TRANSACTION_ERROR": status.HTTP_400_BAD_REQUEST,
        "ESCROW_ERROR": status.HTTP_400_BAD_REQUEST,
        "REFERRAL_ERROR": status.HTTP_400_BAD_REQUEST,
        "EXTERNAL_SERVICE_ERROR": status.HTTP_503_SERVICE_UNAVAILABLE,
        "RATE_LIMIT_ERROR": status.HTTP_429_TOO_MANY_REQUESTS,
    }
    
    status_code = status_code_map.get(exc.error_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    response_data = create_error_response(
        error_code=exc.error_code,
        message=exc.message,
        details=exc.details,
        request_id=request_id,
        status_code=status_code
    )
    
    return JSONResponse(
        status_code=status_code,
        content=response_data
    )

async def http_exception_handler(request: Request, exc: Union[HTTPException, StarletteHTTPException]) -> JSONResponse:
    """Handle HTTP exceptions"""
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    
    # Log the error
    logger.warning(
        f"HTTPException: {exc.status_code} - {exc.detail}",
        extra={
            "request_id": request_id,
            "status_code": exc.status_code,
            "path": request.url.path,
            "method": request.method
        }
    )
    
    response_data = create_error_response(
        error_code="HTTP_ERROR",
        message=str(exc.detail),
        request_id=request_id,
        status_code=exc.status_code
    )
    
    return JSONResponse(
        status_code=exc.status_code,
        content=response_data
    )

async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Handle validation exceptions"""
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    
    # Extract validation errors
    validation_errors = []
    for error in exc.errors():
        validation_errors.append({
            "field": ".".join(str(loc) for loc in error["loc"]),
            "message": error["msg"],
            "type": error["type"]
        })
    
    # Log the error
    logger.warning(
        f"ValidationError: {len(validation_errors)} validation errors",
        extra={
            "request_id": request_id,
            "validation_errors": validation_errors,
            "path": request.url.path,
            "method": request.method
        }
    )
    
    response_data = create_error_response(
        error_code="VALIDATION_ERROR",
        message="Request validation failed",
        details={"validation_errors": validation_errors},
        request_id=request_id,
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY
    )
    
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content=response_data
    )

async def general_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Handle general exceptions"""
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    
    # Log the error with full traceback
    logger.error(
        f"Unhandled exception: {type(exc).__name__} - {str(exc)}",
        extra={
            "request_id": request_id,
            "path": request.url.path,
            "method": request.method,
            "traceback": traceback.format_exc()
        }
    )
    
    # Don't expose internal error details in production
    from app.core.config import settings
    if settings.is_production():
        message = "An internal server error occurred"
        details = None
    else:
        message = f"{type(exc).__name__}: {str(exc)}"
        details = {"traceback": traceback.format_exc()}
    
    response_data = create_error_response(
        error_code="INTERNAL_SERVER_ERROR",
        message=message,
        details=details,
        request_id=request_id,
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
    )
    
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=response_data
    )