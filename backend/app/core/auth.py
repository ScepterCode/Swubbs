"""
Authentication middleware and utilities for Swubs API
"""
import jwt
from fastapi import HTTPException, status, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional, Dict, Any
import logging
from datetime import datetime, timezone
import re

from app.core.config import settings
from app.core.supabase import supabase_client
from app.core.audit import log_authentication_event, AuditEventType

logger = logging.getLogger(__name__)

# HTTP Bearer token scheme
security = HTTPBearer()

class AuthenticationError(HTTPException):
    """Custom authentication error"""
    def __init__(self, detail: str = "Authentication failed"):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail,
            headers={"WWW-Authenticate": "Bearer"},
        )

class AuthorizationError(HTTPException):
    """Custom authorization error"""
    def __init__(self, detail: str = "Insufficient permissions"):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )

def validate_phone_number(phone: str) -> bool:
    """
    Validate Nigerian phone number format
    Accepts formats: +234XXXXXXXXXX, 234XXXXXXXXXX, 0XXXXXXXXXX
    """
    # Remove spaces and dashes
    phone = re.sub(r'[\s\-]', '', phone)
    
    # Nigerian phone number patterns
    patterns = [
        r'^\+234[789][01]\d{8}$',  # +234XXXXXXXXXX
        r'^234[789][01]\d{8}$',   # 234XXXXXXXXXX  
        r'^0[789][01]\d{8}$',     # 0XXXXXXXXXX
    ]
    
    return any(re.match(pattern, phone) for pattern in patterns)

def normalize_phone_number(phone: str) -> str:
    """
    Normalize phone number to +234XXXXXXXXXX format
    """
    # Remove spaces and dashes
    phone = re.sub(r'[\s\-]', '', phone)
    
    if phone.startswith('+234'):
        return phone
    elif phone.startswith('234'):
        return '+' + phone
    elif phone.startswith('0'):
        return '+234' + phone[1:]
    else:
        raise ValueError(f"Invalid phone number format: {phone}")

async def verify_supabase_jwt(token: str, request: Optional[Request] = None) -> Dict[str, Any]:
    """
    Verify Supabase JWT token and return user data with audit logging
    """
    try:
        # Get JWT secret from Supabase (this would be the JWT secret from your Supabase project)
        # For now, we'll verify using Supabase client
        supabase = supabase_client.client
        
        # Set the auth token for this request
        supabase.auth.set_session(access_token=token, refresh_token="")
        
        # Get user from token
        user_response = supabase.auth.get_user(token)
        
        if user_response.user is None:
            # Log failed authentication
            await log_authentication_event(
                AuditEventType.LOGIN_FAILURE,
                None,
                False,
                {"reason": "Invalid or expired token"},
                request
            )
            raise AuthenticationError("Invalid or expired token")
        
        user_data = {
            "user_id": user_response.user.id,
            "email": user_response.user.email,
            "phone": user_response.user.phone,
            "role": user_response.user.user_metadata.get("role", "buyer"),
            "aud": user_response.user.aud,
            "exp": user_response.user.user_metadata.get("exp"),
        }
        
        # Log successful authentication
        await log_authentication_event(
            AuditEventType.LOGIN_SUCCESS,
            user_data["user_id"],
            True,
            {"email": user_data["email"], "role": user_data["role"]},
            request
        )
        
        return user_data
        
    except AuthenticationError:
        raise
    except Exception as e:
        logger.error(f"JWT verification failed: {e}")
        # Log failed authentication
        await log_authentication_event(
            AuditEventType.LOGIN_FAILURE,
            None,
            False,
            {"reason": str(e)},
            request
        )
        raise AuthenticationError("Invalid or expired token")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> Dict[str, Any]:
    """
    Dependency to get current authenticated user from JWT token
    """
    try:
        token = credentials.credentials
        user_data = await verify_supabase_jwt(token)
        return user_data
    except AuthenticationError:
        raise
    except Exception as e:
        logger.error(f"Authentication error: {e}")
        raise AuthenticationError("Authentication failed")

async def get_current_user_profile(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """
    Get full user profile from database
    """
    try:
        supabase = supabase_client.service_client
        
        # Get user profile from database
        result = supabase.table("profiles").select("*").eq("id", current_user["user_id"]).execute()
        
        if not result.data:
            # Create profile if it doesn't exist
            profile_data = {
                "id": current_user["user_id"],
                "phone": current_user.get("phone"),
                "wallet_id": current_user.get("phone"),  # Use phone as wallet ID
                "role": current_user.get("role", "buyer"),
            }
            
            create_result = supabase.table("profiles").insert(profile_data).execute()
            if create_result.data:
                return create_result.data[0]
            else:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Failed to create user profile"
                )
        
        return result.data[0]
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get user profile: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve user profile"
        )

async def lookup_user_by_phone(phone: str) -> Optional[Dict[str, Any]]:
    """
    Look up user by phone number
    """
    try:
        if not validate_phone_number(phone):
            return None
        
        normalized_phone = normalize_phone_number(phone)
        
        supabase = supabase_client.service_client
        result = supabase.table("profiles").select("*").eq("phone", normalized_phone).execute()
        
        if result.data:
            return result.data[0]
        
        return None
        
    except Exception as e:
        logger.error(f"Failed to lookup user by phone {phone}: {e}")
        return None

def require_role(required_role: str):
    """
    Decorator factory to require specific user role
    """
    def role_checker(current_user: Dict[str, Any] = Depends(get_current_user_profile)):
        user_role = current_user.get("role", "buyer")
        
        # Define role hierarchy
        role_hierarchy = {
            "buyer": 1,
            "seller": 2,
            "affiliate": 3,
            "admin": 4
        }
        
        required_level = role_hierarchy.get(required_role, 0)
        user_level = role_hierarchy.get(user_role, 0)
        
        if user_level < required_level:
            raise AuthorizationError(f"Role '{required_role}' or higher required")
        
        return current_user
    
    return role_checker

# Convenience decorators for common roles
require_seller = require_role("seller")
require_affiliate = require_role("affiliate") 
require_admin = require_role("admin")

async def create_user_profile(user_id: str, phone: str, role: str = "buyer") -> Dict[str, Any]:
    """
    Create user profile after successful authentication
    """
    try:
        if not validate_phone_number(phone):
            raise ValueError(f"Invalid phone number: {phone}")
        
        normalized_phone = normalize_phone_number(phone)
        
        profile_data = {
            "id": user_id,
            "phone": normalized_phone,
            "wallet_id": normalized_phone,  # Use phone as wallet ID
            "role": role,
        }
        
        supabase = supabase_client.service_client
        result = supabase.table("profiles").insert(profile_data).execute()
        
        if not result.data:
            raise Exception("Failed to create profile")
        
        # Create initial balance record
        balance_data = {
            "user_id": user_id,
            "amount": 0.00
        }
        
        balance_result = supabase.table("balances").insert(balance_data).execute()
        
        if not balance_result.data:
            logger.warning(f"Failed to create initial balance for user {user_id}")
        
        return result.data[0]
        
    except Exception as e:
        logger.error(f"Failed to create user profile: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create user profile"
        )