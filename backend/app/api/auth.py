from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, Field, validator
from typing import Optional, Dict, Any
import logging

from app.core.auth import (
    get_current_user,
    get_current_user_profile,
    lookup_user_by_phone,
    validate_phone_number,
    normalize_phone_number,
    create_user_profile,
    verify_supabase_jwt
)
from app.core.validation import SecurityValidator, ValidationError
from app.core.rate_limiting import rate_limit
from app.core.supabase import supabase_client
from app.models.auth import (
    OTPRequest, OTPVerification, AuthResponse, UserProfile,
    EmailPasswordSignup, PasswordReset, PasswordResetConfirm
)
from app.services.auth import auth_service

logger = logging.getLogger(__name__)

router = APIRouter()

@router.post("/otp/send")
@rate_limit("otp_send")
async def send_otp(request: OTPRequest):
    """Send OTP to phone number"""
    try:
        result = await auth_service.send_otp(request.phone)
        
        if result["success"]:
            logger.info(f"OTP sent successfully to {request.phone}")
            return {
                "success": True,
                "message": result["message"],
                "expires_in": result["expires_in"]
            }
        else:
            logger.warning(f"Failed to send OTP to {request.phone}: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except Exception as e:
        logger.error(f"Error sending OTP: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to send OTP"
        )


@router.post("/otp/verify", response_model=AuthResponse)
@rate_limit("otp_verify")
async def verify_otp_endpoint(request: OTPVerification):
    """Verify OTP and authenticate user"""
    try:
        result = await auth_service.verify_otp(request.phone, request.otp)
        
        if result["success"]:
            logger.info(f"OTP verified successfully for {request.phone}")
            return AuthResponse(
                success=True,
                user=UserProfile(**result["user"]),
                tokens=result["tokens"],
                is_new_user=result["is_new_user"],
                message="Authentication successful"
            )
        else:
            logger.warning(f"OTP verification failed for {request.phone}: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except Exception as e:
        logger.error(f"Error verifying OTP: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to verify OTP"
        )

class TokenVerifyRequest(BaseModel):
    """Request model for token verification"""
    token: str = Field(..., description="JWT token to verify")

class TokenVerifyResponse(BaseModel):
    """Response model for token verification"""
    valid: bool
    user_id: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[str] = None

class UserProfileResponse(BaseModel):
    """Response model for user profile"""
    id: str
    phone: Optional[str] = None
    wallet_id: Optional[str] = None
    role: str
    created_at: str
    updated_at: str

class PhoneLookupRequest(BaseModel):
    """Request model for phone lookup"""
    phone: str = Field(..., description="Phone number to lookup")
    
    @validator('phone')
    def validate_phone_format(cls, v):
        if not validate_phone_number(v):
            raise ValueError('Invalid phone number format')
        return normalize_phone_number(v)

class PhoneLookupResponse(BaseModel):
    """Response model for phone lookup"""
    found: bool
    user_id: Optional[str] = None
    wallet_id: Optional[str] = None
    role: Optional[str] = None

class ProfileCreateRequest(BaseModel):
    """Request model for profile creation"""
    phone: str = Field(..., description="User phone number")
    role: str = Field(default="buyer", description="User role")
    
    @validator('phone')
    def validate_phone_format(cls, v):
        if not validate_phone_number(v):
            raise ValueError('Invalid phone number format')
        return normalize_phone_number(v)
    
    @validator('role')
    def validate_role(cls, v):
        allowed_roles = ["buyer", "seller", "affiliate", "admin"]
        if v not in allowed_roles:
            raise ValueError(f'Role must be one of: {", ".join(allowed_roles)}')
        return v

@router.post("/verify-token", response_model=TokenVerifyResponse)
@rate_limit("auth_verify")
async def verify_token(request: TokenVerifyRequest):
    """
    Verify JWT token and return user information
    """
    try:
        user_data = await verify_supabase_jwt(request.token)
        
        return TokenVerifyResponse(
            valid=True,
            user_id=user_data.get("user_id"),
            email=user_data.get("email"),
            phone=user_data.get("phone"),
            role=user_data.get("role", "buyer")
        )
        
    except ValidationError:
        raise
    except HTTPException as e:
        if e.status_code == status.HTTP_401_UNAUTHORIZED:
            return TokenVerifyResponse(valid=False)
        raise
    except Exception as e:
        logger.error(f"Token verification error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Token verification failed"
        )

@router.get("/profile", response_model=UserProfileResponse)
async def get_profile(current_user: Dict[str, Any] = Depends(get_current_user_profile)):
    """
    Get current user's profile
    """
    return UserProfileResponse(
        id=current_user["id"],
        phone=current_user.get("phone"),
        wallet_id=current_user.get("wallet_id"),
        role=current_user.get("role", "buyer"),
        created_at=current_user.get("created_at", ""),
        updated_at=current_user.get("updated_at", "")
    )

@router.post("/lookup-phone", response_model=PhoneLookupResponse)
async def lookup_phone(
    request: PhoneLookupRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Look up user by phone number
    """
    try:
        user_profile = await lookup_user_by_phone(request.phone)
        
        if user_profile:
            return PhoneLookupResponse(
                found=True,
                user_id=user_profile["id"],
                wallet_id=user_profile.get("wallet_id"),
                role=user_profile.get("role", "buyer")
            )
        else:
            return PhoneLookupResponse(found=False)
            
    except Exception as e:
        logger.error(f"Phone lookup error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Phone lookup failed"
        )

@router.post("/create-profile", response_model=UserProfileResponse)
async def create_profile(
    request: ProfileCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Create user profile (typically called after successful Supabase auth)
    """
    try:
        # Check if profile already exists
        existing_profile = await lookup_user_by_phone(request.phone)
        if existing_profile:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Profile with this phone number already exists"
            )
        
        # Create new profile
        profile = await create_user_profile(
            user_id=current_user["user_id"],
            phone=request.phone,
            role=request.role
        )
        
        return UserProfileResponse(
            id=profile["id"],
            phone=profile.get("phone"),
            wallet_id=profile.get("wallet_id"),
            role=profile.get("role", "buyer"),
            created_at=profile.get("created_at", ""),
            updated_at=profile.get("updated_at", "")
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Profile creation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Profile creation failed"
        )

@router.get("/me")
async def get_current_user_info(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Get current authenticated user information (minimal)
    """
    return {
        "user_id": current_user.get("user_id"),
        "email": current_user.get("email"),
        "phone": current_user.get("phone"),
        "role": current_user.get("role", "buyer"),
        "authenticated": True
    }


@router.post("/register")
@rate_limit("auth_register")
async def register_user(request: EmailPasswordSignup):
    """
    Register new user with email, password, and role selection
    """
    try:
        result = await auth_service.register_with_email(
            email=request.email,
            password=request.password,
            role=request.role,
            phone=request.phone,
            first_name=getattr(request, 'first_name', None),
            last_name=getattr(request, 'last_name', None)
        )
        
        if result["success"]:
            logger.info(f"User registered successfully: {request.email}")
            return {
                "success": True,
                "message": result["message"],
                "user": result["user"],
                "email_sent": result.get("email_sent", False)
            }
        else:
            logger.warning(f"Registration failed for {request.email}: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Registration failed"
        )


class EmailVerificationRequest(BaseModel):
    """Request model for email verification"""
    token: str = Field(..., description="Email verification token")


@router.post("/verify-email")
@rate_limit("auth_verify_email")
async def verify_email_endpoint(request: EmailVerificationRequest):
    """
    Verify email address with token
    """
    try:
        result = await auth_service.verify_email(request.token)
        
        if result["success"]:
            logger.info(f"Email verified successfully")
            return {
                "success": True,
                "message": result["message"],
                "user": result.get("user"),
                "tokens": result.get("tokens")
            }
        else:
            logger.warning(f"Email verification failed: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Email verification error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Email verification failed"
        )


@router.post("/forgot-password")
@rate_limit("auth_forgot_password")
async def forgot_password(request: PasswordReset):
    """
    Request password reset email
    """
    try:
        result = await auth_service.request_password_reset(request.email)
        
        logger.info(f"Password reset requested for {request.email}")
        return {
            "success": True,
            "message": result["message"]
        }
            
    except Exception as e:
        logger.error(f"Password reset request error: {str(e)}")
        # Don't reveal errors for security
        return {
            "success": True,
            "message": "If the email exists, a password reset link has been sent"
        }


@router.post("/reset-password")
@rate_limit("auth_reset_password")
async def reset_password_endpoint(request: PasswordResetConfirm):
    """
    Reset password with token
    """
    try:
        result = await auth_service.reset_password(
            request.token,
            request.new_password
        )
        
        if result["success"]:
            logger.info(f"Password reset successfully")
            return {
                "success": True,
                "message": result["message"]
            }
        else:
            logger.warning(f"Password reset failed: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Password reset error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Password reset failed"
        )


class ResendVerificationRequest(BaseModel):
    """Request model for resending verification email"""
    email: str = Field(..., description="User email address")


@router.post("/resend-verification")
@rate_limit("auth_resend_verification")
async def resend_verification(request: ResendVerificationRequest):
    """
    Resend email verification link
    """
    try:
        result = await auth_service.resend_verification_email(request.email)
        
        if result["success"]:
            logger.info(f"Verification email resent to {request.email}")
            return {
                "success": True,
                "message": result["message"]
            }
        else:
            logger.warning(f"Resend verification failed for {request.email}: {result['error']}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result["error"]
            )
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Resend verification error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to resend verification email"
        )
