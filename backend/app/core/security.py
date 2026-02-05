"""
Security middleware and utilities
"""
import secrets
import hashlib
import hmac
from typing import Optional, Dict, Any
from fastapi import Request, Response, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.base import BaseHTTPMiddleware
import logging
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Middleware to add security headers to all responses"""
    
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        
        # Security headers
        security_headers = {
            # Prevent XSS attacks
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "X-XSS-Protection": "1; mode=block",
            
            # HTTPS enforcement (in production)
            "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
            
            # Content Security Policy
            "Content-Security-Policy": (
                "default-src 'self'; "
                "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
                "style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data: https:; "
                "font-src 'self' data:; "
                "connect-src 'self' https:; "
                "frame-ancestors 'none';"
            ),
            
            # Referrer policy
            "Referrer-Policy": "strict-origin-when-cross-origin",
            
            # Permissions policy
            "Permissions-Policy": (
                "geolocation=(), "
                "microphone=(), "
                "camera=(), "
                "payment=(), "
                "usb=(), "
                "magnetometer=(), "
                "gyroscope=(), "
                "speaker=()"
            ),
            
            # Custom security headers
            "X-API-Version": "1.0.0",
            "X-Request-ID": getattr(request.state, 'request_id', 'unknown'),
        }
        
        # Add headers to response
        for header, value in security_headers.items():
            response.headers[header] = value
        
        return response

class CSRFProtection:
    """CSRF protection utilities"""
    
    def __init__(self, secret_key: str):
        self.secret_key = secret_key.encode() if isinstance(secret_key, str) else secret_key
    
    def generate_token(self, user_id: str, timestamp: Optional[int] = None) -> str:
        """Generate CSRF token for user"""
        if timestamp is None:
            timestamp = int(datetime.utcnow().timestamp())
        
        # Create token payload
        payload = f"{user_id}:{timestamp}"
        
        # Generate HMAC signature
        signature = hmac.new(
            self.secret_key,
            payload.encode(),
            hashlib.sha256
        ).hexdigest()
        
        # Combine payload and signature
        token = f"{payload}:{signature}"
        
        return token
    
    def verify_token(self, token: str, user_id: str, max_age_seconds: int = 3600) -> bool:
        """Verify CSRF token"""
        try:
            # Split token
            parts = token.split(':')
            if len(parts) != 3:
                return False
            
            token_user_id, timestamp_str, signature = parts
            
            # Verify user ID matches
            if token_user_id != user_id:
                return False
            
            # Verify timestamp is not too old
            timestamp = int(timestamp_str)
            current_timestamp = int(datetime.utcnow().timestamp())
            
            if current_timestamp - timestamp > max_age_seconds:
                return False
            
            # Verify signature
            payload = f"{token_user_id}:{timestamp_str}"
            expected_signature = hmac.new(
                self.secret_key,
                payload.encode(),
                hashlib.sha256
            ).hexdigest()
            
            return hmac.compare_digest(signature, expected_signature)
            
        except (ValueError, TypeError) as e:
            logger.warning(f"CSRF token verification error: {e}")
            return False

class RequestValidationMiddleware(BaseHTTPMiddleware):
    """Middleware for request validation and security checks"""
    
    def __init__(self, app, max_request_size: int = 10 * 1024 * 1024):  # 10MB default
        super().__init__(app)
        self.max_request_size = max_request_size
    
    async def dispatch(self, request: Request, call_next):
        # Generate unique request ID
        request_id = secrets.token_hex(16)
        request.state.request_id = request_id
        
        # Check request size
        content_length = request.headers.get('content-length')
        if content_length and int(content_length) > self.max_request_size:
            logger.warning(f"Request too large: {content_length} bytes from {request.client.host}")
            return Response(
                content='{"error": "Request too large"}',
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                media_type="application/json"
            )
        
        # Validate Content-Type for POST/PUT requests
        if request.method in ['POST', 'PUT', 'PATCH']:
            content_type = request.headers.get('content-type', '')
            if not content_type.startswith(('application/json', 'multipart/form-data')):
                logger.warning(f"Invalid content type: {content_type} from {request.client.host}")
                return Response(
                    content='{"error": "Invalid content type"}',
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    media_type="application/json"
                )
        
        # Check for suspicious headers
        suspicious_headers = [
            'x-forwarded-for',
            'x-real-ip',
            'x-cluster-client-ip',
            'x-forwarded',
            'forwarded-for',
            'forwarded'
        ]
        
        for header in suspicious_headers:
            if header in request.headers:
                # Log potential proxy/forwarding attempts
                logger.info(f"Proxy header detected: {header}={request.headers[header]}")
        
        # Process request
        try:
            response = await call_next(request)
            return response
        except Exception as e:
            logger.error(f"Request processing error for {request_id}: {e}")
            return Response(
                content='{"error": "Internal server error"}',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                media_type="application/json"
            )

class SecureTokenValidator:
    """Secure token validation utilities"""
    
    @staticmethod
    def validate_jwt_structure(token: str) -> bool:
        """Validate JWT token structure without verifying signature"""
        try:
            parts = token.split('.')
            return len(parts) == 3 and all(len(part) > 0 for part in parts)
        except:
            return False
    
    @staticmethod
    def extract_token_claims(token: str) -> Optional[Dict[str, Any]]:
        """Extract claims from JWT token (for logging/debugging only)"""
        try:
            import base64
            import json
            
            # Split token
            parts = token.split('.')
            if len(parts) != 3:
                return None
            
            # Decode payload (add padding if needed)
            payload = parts[1]
            payload += '=' * (4 - len(payload) % 4)
            
            decoded = base64.urlsafe_b64decode(payload)
            claims = json.loads(decoded)
            
            return claims
        except Exception as e:
            logger.warning(f"Token claims extraction error: {e}")
            return None

class InputSanitizer:
    """Input sanitization utilities"""
    
    @staticmethod
    def sanitize_filename(filename: str) -> str:
        """Sanitize filename to prevent directory traversal"""
        import os
        import re
        
        # Remove directory separators and special characters
        filename = os.path.basename(filename)
        filename = re.sub(r'[^\w\-_\.]', '', filename)
        
        # Limit length
        if len(filename) > 255:
            name, ext = os.path.splitext(filename)
            filename = name[:250] + ext
        
        return filename
    
    @staticmethod
    def validate_json_depth(data: Any, max_depth: int = 10, current_depth: int = 0) -> bool:
        """Validate JSON object depth to prevent DoS attacks"""
        if current_depth > max_depth:
            return False
        
        if isinstance(data, dict):
            return all(
                InputSanitizer.validate_json_depth(value, max_depth, current_depth + 1)
                for value in data.values()
            )
        elif isinstance(data, list):
            return all(
                InputSanitizer.validate_json_depth(item, max_depth, current_depth + 1)
                for item in data
            )
        
        return True
    
    @staticmethod
    def validate_json_size(data: Any, max_size: int = 1024 * 1024) -> bool:
        """Validate JSON object size"""
        import json
        try:
            json_str = json.dumps(data)
            return len(json_str.encode('utf-8')) <= max_size
        except:
            return False

# Security utilities
def generate_secure_pin(length: int = 6) -> str:
    """Generate cryptographically secure PIN"""
    import random
    import string
    
    # Use SystemRandom for cryptographic security
    secure_random = random.SystemRandom()
    digits = string.digits
    
    return ''.join(secure_random.choice(digits) for _ in range(length))

def hash_pin(pin: str, salt: Optional[str] = None) -> tuple[str, str]:
    """Hash PIN with salt using PBKDF2"""
    import hashlib
    import os
    
    if salt is None:
        salt = os.urandom(32).hex()
    
    # Use PBKDF2 with SHA-256
    pin_hash = hashlib.pbkdf2_hmac(
        'sha256',
        pin.encode('utf-8'),
        bytes.fromhex(salt),
        100000  # 100,000 iterations
    ).hex()
    
    return pin_hash, salt

def verify_pin(pin: str, pin_hash: str, salt: str) -> bool:
    """Verify PIN against hash"""
    import hashlib
    
    try:
        computed_hash = hashlib.pbkdf2_hmac(
            'sha256',
            pin.encode('utf-8'),
            bytes.fromhex(salt),
            100000
        ).hex()
        
        return hmac.compare_digest(pin_hash, computed_hash)
    except Exception as e:
        logger.error(f"PIN verification error: {e}")
        return False

def generate_secure_token(length: int = 32) -> str:
    """Generate cryptographically secure token"""
    return secrets.token_urlsafe(length)

def constant_time_compare(a: str, b: str) -> bool:
    """Constant-time string comparison to prevent timing attacks"""
    return hmac.compare_digest(a.encode(), b.encode())