"""
Rate limiting middleware and utilities
"""
import time
import asyncio
from typing import Dict, Optional, Callable
from fastapi import Request, HTTPException, status
from fastapi.responses import JSONResponse
import logging
from collections import defaultdict, deque
from datetime import datetime, timedelta
import hashlib

logger = logging.getLogger(__name__)

class RateLimiter:
    """In-memory rate limiter with sliding window"""
    
    def __init__(self):
        # Store request timestamps for each client
        self.clients: Dict[str, deque] = defaultdict(deque)
        # Store blocked clients with unblock time
        self.blocked_clients: Dict[str, float] = {}
        # Lock for thread safety
        self._lock = asyncio.Lock()
    
    async def is_allowed(
        self, 
        client_id: str, 
        max_requests: int, 
        window_seconds: int,
        block_duration: int = 300  # 5 minutes default block
    ) -> tuple[bool, Optional[str]]:
        """
        Check if client is allowed to make request
        Returns (is_allowed, error_message)
        """
        async with self._lock:
            current_time = time.time()
            
            # Check if client is currently blocked
            if client_id in self.blocked_clients:
                if current_time < self.blocked_clients[client_id]:
                    remaining = int(self.blocked_clients[client_id] - current_time)
                    return False, f"Rate limit exceeded. Try again in {remaining} seconds"
                else:
                    # Unblock client
                    del self.blocked_clients[client_id]
            
            # Get client's request history
            client_requests = self.clients[client_id]
            
            # Remove old requests outside the window
            cutoff_time = current_time - window_seconds
            while client_requests and client_requests[0] < cutoff_time:
                client_requests.popleft()
            
            # Check if limit exceeded
            if len(client_requests) >= max_requests:
                # Block client
                self.blocked_clients[client_id] = current_time + block_duration
                logger.warning(f"Rate limit exceeded for client {client_id[:8]}...")
                return False, f"Rate limit exceeded. Maximum {max_requests} requests per {window_seconds} seconds"
            
            # Add current request
            client_requests.append(current_time)
            
            return True, None
    
    async def cleanup_old_entries(self, max_age_seconds: int = 3600):
        """Clean up old entries to prevent memory leaks"""
        async with self._lock:
            current_time = time.time()
            cutoff_time = current_time - max_age_seconds
            
            # Clean up client request histories
            clients_to_remove = []
            for client_id, requests in self.clients.items():
                # Remove old requests
                while requests and requests[0] < cutoff_time:
                    requests.popleft()
                
                # Remove empty client entries
                if not requests:
                    clients_to_remove.append(client_id)
            
            for client_id in clients_to_remove:
                del self.clients[client_id]
            
            # Clean up expired blocks
            expired_blocks = [
                client_id for client_id, unblock_time in self.blocked_clients.items()
                if current_time >= unblock_time
            ]
            for client_id in expired_blocks:
                del self.blocked_clients[client_id]

# Global rate limiter instance
rate_limiter = RateLimiter()

# Rate limit configurations for different endpoints
RATE_LIMITS = {
    # Authentication endpoints - stricter limits
    "auth_login": {"max_requests": 5, "window_seconds": 300},  # 5 per 5 minutes
    "auth_signup": {"max_requests": 3, "window_seconds": 600},  # 3 per 10 minutes
    "auth_verify": {"max_requests": 10, "window_seconds": 300},  # 10 per 5 minutes
    
    # Transfer endpoints - moderate limits
    "wallet_transfer": {"max_requests": 10, "window_seconds": 300},  # 10 per 5 minutes
    "wallet_balance": {"max_requests": 60, "window_seconds": 60},  # 60 per minute
    
    # Escrow endpoints - moderate limits
    "escrow_create": {"max_requests": 20, "window_seconds": 300},  # 20 per 5 minutes
    "escrow_release": {"max_requests": 10, "window_seconds": 300},  # 10 per 5 minutes
    
    # Marketplace endpoints - generous limits
    "marketplace_create": {"max_requests": 50, "window_seconds": 3600},  # 50 per hour
    "marketplace_purchase": {"max_requests": 30, "window_seconds": 300},  # 30 per 5 minutes
    
    # Referral endpoints - moderate limits
    "referral_generate": {"max_requests": 10, "window_seconds": 3600},  # 10 per hour
    "referral_signup": {"max_requests": 5, "window_seconds": 300},  # 5 per 5 minutes
    
    # Crypto endpoints - stricter limits
    "crypto_swap": {"max_requests": 5, "window_seconds": 300},  # 5 per 5 minutes
    "crypto_rates": {"max_requests": 30, "window_seconds": 60},  # 30 per minute
    
    # Default limits
    "default": {"max_requests": 100, "window_seconds": 60},  # 100 per minute
}

def get_client_id(request: Request) -> str:
    """Generate unique client identifier"""
    # Try to get user ID from request state (set by auth middleware)
    user_id = getattr(request.state, 'user_id', None)
    if user_id:
        return f"user:{user_id}"
    
    # Fall back to IP address
    client_ip = request.client.host if request.client else "unknown"
    
    # Include user agent for better uniqueness
    user_agent = request.headers.get("user-agent", "")
    
    # Create hash of IP + user agent
    client_hash = hashlib.sha256(f"{client_ip}:{user_agent}".encode()).hexdigest()[:16]
    
    return f"ip:{client_hash}"

def create_rate_limit_middleware(endpoint_type: str):
    """Create rate limiting middleware for specific endpoint type"""
    
    async def rate_limit_middleware(request: Request, call_next: Callable):
        # Get rate limit config
        config = RATE_LIMITS.get(endpoint_type, RATE_LIMITS["default"])
        
        # Get client identifier
        client_id = get_client_id(request)
        
        # Check rate limit
        is_allowed, error_message = await rate_limiter.is_allowed(
            client_id=client_id,
            max_requests=config["max_requests"],
            window_seconds=config["window_seconds"]
        )
        
        if not is_allowed:
            logger.warning(f"Rate limit exceeded for {endpoint_type} by client {client_id[:16]}...")
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "Rate limit exceeded",
                    "message": error_message,
                    "endpoint_type": endpoint_type
                },
                headers={
                    "Retry-After": "300",  # Suggest retry after 5 minutes
                    "X-RateLimit-Limit": str(config["max_requests"]),
                    "X-RateLimit-Window": str(config["window_seconds"])
                }
            )
        
        # Process request
        response = await call_next(request)
        
        # Add rate limit headers to response
        response.headers["X-RateLimit-Limit"] = str(config["max_requests"])
        response.headers["X-RateLimit-Window"] = str(config["window_seconds"])
        
        return response
    
    return rate_limit_middleware

# Decorator for applying rate limits to specific endpoints
def rate_limit(endpoint_type: str):
    """Decorator to apply rate limiting to FastAPI endpoints"""
    def decorator(func):
        # Store rate limit info in function metadata
        func._rate_limit_type = endpoint_type
        return func
    return decorator

# Background task to clean up old rate limit entries
async def cleanup_rate_limiter():
    """Background task to clean up old rate limiter entries"""
    while True:
        try:
            await rate_limiter.cleanup_old_entries()
            await asyncio.sleep(300)  # Clean up every 5 minutes
        except Exception as e:
            logger.error(f"Error in rate limiter cleanup: {e}")
            await asyncio.sleep(60)  # Retry after 1 minute on error