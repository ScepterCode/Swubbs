"""
Authentication models for OTP, JWT tokens, and user profiles.
"""

from pydantic import BaseModel, Field, validator
from typing import Optional, Literal
from datetime import datetime
import re


class OTPRequest(BaseModel):
    """Request model for OTP generation"""
    phone: str = Field(..., description="Phone number in international format")
    
    @validator('phone')
    def validate_phone(cls, v):
        # Nigerian phone number validation
        if not re.match(r'^\+234[789][01]\d{8}$', v):
            raise ValueError('Invalid Nigerian phone number format')
        return v


class OTPVerification(BaseModel):
    """Request model for OTP verification"""
    phone: str = Field(..., description="Phone number in international format")
    otp: str = Field(..., min_length=6, max_length=6, description="6-digit OTP code")
    
    @validator('phone')
    def validate_phone(cls, v):
        if not re.match(r'^\+234[789][01]\d{8}$', v):
            raise ValueError('Invalid Nigerian phone number format')
        return v
    
    @validator('otp')
    def validate_otp(cls, v):
        if not v.isdigit():
            raise ValueError('OTP must contain only digits')
        return v


class EmailPasswordLogin(BaseModel):
    """Request model for email/password login"""
    email: str = Field(..., description="User email address")
    password: str = Field(..., min_length=8, description="User password")
    
    @validator('email')
    def validate_email(cls, v):
        email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        if not re.match(email_regex, v):
            raise ValueError('Invalid email format')
        return v.lower()


class EmailPasswordSignup(BaseModel):
    """Request model for email/password signup"""
    email: str = Field(..., description="User email address")
    password: str = Field(..., min_length=8, description="User password")
    confirm_password: str = Field(..., description="Password confirmation")
    phone: Optional[str] = Field(None, description="Optional phone number")
    role: Literal["buyer", "seller", "affiliate"] = Field(default="buyer", description="User role")
    first_name: Optional[str] = Field(None, max_length=50, description="User first name")
    last_name: Optional[str] = Field(None, max_length=50, description="User last name")
    
    @validator('email')
    def validate_email(cls, v):
        email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        if not re.match(email_regex, v):
            raise ValueError('Invalid email format')
        return v.lower()
    
    @validator('password')
    def validate_password(cls, v):
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters long')
        if not re.search(r'[A-Z]', v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not re.search(r'[a-z]', v):
            raise ValueError('Password must contain at least one lowercase letter')
        if not re.search(r'\d', v):
            raise ValueError('Password must contain at least one digit')
        return v
    
    @validator('confirm_password')
    def passwords_match(cls, v, values):
        if 'password' in values and v != values['password']:
            raise ValueError('Passwords do not match')
        return v
    
    @validator('phone')
    def validate_phone(cls, v):
        if v and not re.match(r'^\+234[789][01]\d{8}$', v):
            raise ValueError('Invalid Nigerian phone number format')
        return v


class TokenRefresh(BaseModel):
    """Request model for token refresh"""
    refresh_token: str = Field(..., description="Refresh token")


class PasswordReset(BaseModel):
    """Request model for password reset"""
    email: str = Field(..., description="User email address")
    
    @validator('email')
    def validate_email(cls, v):
        email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        if not re.match(email_regex, v):
            raise ValueError('Invalid email format')
        return v.lower()


class PasswordResetConfirm(BaseModel):
    """Request model for password reset confirmation"""
    token: str = Field(..., description="Password reset token")
    new_password: str = Field(..., min_length=8, description="New password")
    confirm_password: str = Field(..., description="Password confirmation")
    
    @validator('new_password')
    def validate_password(cls, v):
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters long')
        if not re.search(r'[A-Z]', v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not re.search(r'[a-z]', v):
            raise ValueError('Password must contain at least one lowercase letter')
        if not re.search(r'\d', v):
            raise ValueError('Password must contain at least one digit')
        return v
    
    @validator('confirm_password')
    def passwords_match(cls, v, values):
        if 'new_password' in values and v != values['new_password']:
            raise ValueError('Passwords do not match')
        return v


class OTPCode(BaseModel):
    """OTP code database model"""
    id: Optional[str] = None
    phone: str
    otp_hash: str
    expires_at: datetime
    attempts: int = 0
    created_at: datetime


class UserProfile(BaseModel):
    """User profile model"""
    id: str
    phone: Optional[str] = None
    email: Optional[str] = None
    wallet_id: str
    role: Literal["buyer", "seller", "affiliate", "admin"] = "buyer"
    is_active: bool = True
    is_verified: bool = False
    created_at: datetime
    updated_at: datetime
    
    # Optional profile fields
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    date_of_birth: Optional[datetime] = None


class AuthToken(BaseModel):
    """Authentication token model"""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class AuthResponse(BaseModel):
    """Authentication response model"""
    success: bool
    user: Optional[UserProfile] = None
    tokens: Optional[AuthToken] = None
    is_new_user: bool = False
    message: Optional[str] = None
    error: Optional[str] = None


class ProfileUpdate(BaseModel):
    """Profile update request model"""
    first_name: Optional[str] = Field(None, max_length=50)
    last_name: Optional[str] = Field(None, max_length=50)
    bio: Optional[str] = Field(None, max_length=500)
    location: Optional[str] = Field(None, max_length=100)
    date_of_birth: Optional[datetime] = None
    
    @validator('first_name', 'last_name')
    def validate_names(cls, v):
        if v and not re.match(r'^[a-zA-Z\s]+$', v):
            raise ValueError('Names can only contain letters and spaces')
        return v
    
    @validator('date_of_birth')
    def validate_age(cls, v):
        if v and v > datetime.now():
            raise ValueError('Date of birth cannot be in the future')
        if v and (datetime.now() - v).days < 18 * 365:
            raise ValueError('User must be at least 18 years old')
        return v


class UserSettings(BaseModel):
    """User settings model"""
    user_id: str
    notifications_enabled: bool = True
    email_notifications: bool = True
    sms_notifications: bool = True
    push_notifications: bool = True
    marketing_emails: bool = False
    two_factor_enabled: bool = False
    language: str = "en"
    currency: str = "NGN"
    timezone: str = "Africa/Lagos"
    theme: Literal["light", "dark", "auto"] = "auto"


class Session(BaseModel):
    """User session model"""
    id: str
    user_id: str
    device_info: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    created_at: datetime
    last_active: datetime
    expires_at: datetime
    is_active: bool = True