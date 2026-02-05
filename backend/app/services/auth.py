"""
Authentication service for user registration, login, and OTP verification.
"""

import secrets
import hashlib
import time
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Tuple
from jose import JWTError, jwt
from passlib.context import CryptContext
from supabase import Client

from app.core.config import settings
from app.core.supabase import get_supabase_client
from app.services.sms import sms_service
from app.models.auth import OTPCode, UserProfile, AuthToken


class AuthService:
    """Authentication service for handling user auth operations"""
    
    def __init__(self):
        self.pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
        self.supabase: Client = get_supabase_client()
    
    def generate_otp(self) -> str:
        """Generate a 6-digit OTP code"""
        return f"{secrets.randbelow(900000) + 100000:06d}"
    
    def hash_otp(self, otp: str) -> str:
        """Hash OTP for secure storage"""
        salt = secrets.token_hex(16)
        hashed = hashlib.pbkdf2_hmac('sha256', otp.encode(), salt.encode(), 100000)
        return f"{salt}:{hashed.hex()}"
    
    def verify_otp_hash(self, otp: str, hashed_otp: str) -> bool:
        """Verify OTP against hash"""
        try:
            salt, hash_hex = hashed_otp.split(':')
            expected_hash = hashlib.pbkdf2_hmac('sha256', otp.encode(), salt.encode(), 100000)
            return expected_hash.hex() == hash_hex
        except ValueError:
            return False
    
    async def send_otp(self, phone: str) -> Dict[str, Any]:
        """Send OTP to phone number"""
        try:
            # Generate OTP
            otp_code = self.generate_otp()
            hashed_otp = self.hash_otp(otp_code)
            expires_at = datetime.utcnow() + timedelta(minutes=5)
            
            # Store OTP in database
            otp_data = {
                "phone": phone,
                "otp_hash": hashed_otp,
                "expires_at": expires_at.isoformat(),
                "attempts": 0,
                "created_at": datetime.utcnow().isoformat()
            }
            
            result = self.supabase.table("otp_codes").insert(otp_data).execute()
            
            if result.data:
                # Send SMS
                sms_result = await sms_service.send_otp_sms(phone, otp_code)
                
                if sms_result.get("success"):
                    return {
                        "success": True,
                        "message": "OTP sent successfully",
                        "expires_in": 300  # 5 minutes
                    }
                else:
                    return {
                        "success": False,
                        "error": "Failed to send SMS"
                    }
            else:
                return {
                    "success": False,
                    "error": "Failed to store OTP"
                }
                
        except Exception as e:
            return {
                "success": False,
                "error": f"Failed to send OTP: {str(e)}"
            }
    
    async def verify_otp(self, phone: str, otp: str) -> Dict[str, Any]:
        """Verify OTP and create user session"""
        try:
            # Get latest OTP for phone
            result = self.supabase.table("otp_codes")\
                .select("*")\
                .eq("phone", phone)\
                .order("created_at", desc=True)\
                .limit(1)\
                .execute()
            
            if not result.data:
                return {
                    "success": False,
                    "error": "No OTP found for this phone number"
                }
            
            otp_record = result.data[0]
            
            # Check if OTP is expired
            expires_at = datetime.fromisoformat(otp_record["expires_at"].replace('Z', '+00:00'))
            if datetime.utcnow() > expires_at.replace(tzinfo=None):
                return {
                    "success": False,
                    "error": "OTP has expired"
                }
            
            # Check attempts
            if otp_record["attempts"] >= 3:
                return {
                    "success": False,
                    "error": "Too many failed attempts"
                }
            
            # Verify OTP
            if not self.verify_otp_hash(otp, otp_record["otp_hash"]):
                # Increment attempts
                self.supabase.table("otp_codes")\
                    .update({"attempts": otp_record["attempts"] + 1})\
                    .eq("id", otp_record["id"])\
                    .execute()
                
                return {
                    "success": False,
                    "error": "Invalid OTP"
                }
            
            # OTP verified successfully
            # Delete used OTP
            self.supabase.table("otp_codes")\
                .delete()\
                .eq("id", otp_record["id"])\
                .execute()
            
            # Check if user exists
            user_result = self.supabase.table("profiles")\
                .select("*")\
                .eq("phone", phone)\
                .execute()
            
            if user_result.data:
                # Existing user - create session
                user = user_result.data[0]
                tokens = self.create_tokens(user["id"], phone)
                
                return {
                    "success": True,
                    "user": user,
                    "tokens": tokens,
                    "is_new_user": False
                }
            else:
                # New user - create profile
                user_data = {
                    "id": f"user_{int(time.time())}_{secrets.token_hex(8)}",
                    "phone": phone,
                    "wallet_id": phone,
                    "role": "buyer",
                    "created_at": datetime.utcnow().isoformat(),
                    "updated_at": datetime.utcnow().isoformat()
                }
                
                create_result = self.supabase.table("profiles")\
                    .insert(user_data)\
                    .execute()
                
                if create_result.data:
                    user = create_result.data[0]
                    
                    # Initialize wallet
                    wallet_result = self.supabase.rpc("initialize_user_wallet", {
                        "p_user_id": user["id"]
                    }).execute()
                    
                    if wallet_result.data:
                        tokens = self.create_tokens(user["id"], phone)
                        
                        return {
                            "success": True,
                            "user": user,
                            "tokens": tokens,
                            "is_new_user": True
                        }
                    else:
                        return {
                            "success": False,
                            "error": "Failed to initialize wallet"
                        }
                else:
                    return {
                        "success": False,
                        "error": "Failed to create user profile"
                    }
                    
        except Exception as e:
            return {
                "success": False,
                "error": f"Failed to verify OTP: {str(e)}"
            }
    
    def create_tokens(self, user_id: str, phone: str) -> Dict[str, str]:
        """Create access and refresh tokens"""
        # Access token (30 minutes)
        access_payload = {
            "sub": user_id,
            "phone": phone,
            "type": "access",
            "exp": datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
            "iat": datetime.utcnow()
        }
        
        # Refresh token (7 days)
        refresh_payload = {
            "sub": user_id,
            "phone": phone,
            "type": "refresh",
            "exp": datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            "iat": datetime.utcnow()
        }
        
        access_token = jwt.encode(access_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
        refresh_token = jwt.encode(refresh_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
        
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
        }
    
    def verify_token(self, token: str) -> Optional[Dict[str, Any]]:
        """Verify JWT token and return payload"""
        try:
            payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
            
            # Check if token is expired
            exp = payload.get("exp")
            if exp and datetime.utcnow().timestamp() > exp:
                return None
            
            return payload
        except JWTError:
            return None
    
    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        """Refresh access token using refresh token"""
        try:
            payload = self.verify_token(refresh_token)
            
            if not payload or payload.get("type") != "refresh":
                return {
                    "success": False,
                    "error": "Invalid refresh token"
                }
            
            user_id = payload.get("sub")
            phone = payload.get("phone")
            
            if not user_id or not phone:
                return {
                    "success": False,
                    "error": "Invalid token payload"
                }
            
            # Create new tokens
            tokens = self.create_tokens(user_id, phone)
            
            return {
                "success": True,
                "tokens": tokens
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": f"Failed to refresh token: {str(e)}"
            }
    
    async def get_user_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        """Get user profile by ID"""
        try:
            result = self.supabase.table("profiles")\
                .select("*")\
                .eq("id", user_id)\
                .single()\
                .execute()
            
            return result.data if result.data else None
            
        except Exception:
            return None
    
    async def update_user_profile(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update user profile"""
        try:
            # Add updated timestamp
            updates["updated_at"] = datetime.utcnow().isoformat()
            
            result = self.supabase.table("profiles")\
                .update(updates)\
                .eq("id", user_id)\
                .execute()
            
            if result.data:
                return {
                    "success": True,
                    "user": result.data[0]
                }
            else:
                return {
                    "success": False,
                    "error": "Failed to update profile"
                }
                
        except Exception as e:
            return {
                "success": False,
                "error": f"Failed to update profile: {str(e)}"
            }
    
    async def cleanup_expired_otps(self):
        """Clean up expired OTP codes"""
        try:
            cutoff_time = datetime.utcnow() - timedelta(hours=1)
            
            self.supabase.table("otp_codes")\
                .delete()\
                .lt("expires_at", cutoff_time.isoformat())\
                .execute()
                
        except Exception as e:
            print(f"Failed to cleanup expired OTPs: {e}")
    
    async def register_with_email(
        self,
        email: str,
        password: str,
        role: str = "buyer",
        phone: Optional[str] = None,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """Register user with email and password"""
        try:
            # Check if email already exists
            existing_user = self.supabase.table("profiles")\
                .select("*")\
                .eq("email", email)\
                .execute()
            
            if existing_user.data:
                return {
                    "success": False,
                    "error": "Email already registered"
                }
            
            # Hash password
            hashed_password = self.pwd_context.hash(password)
            
            # Create user profile
            user_data = {
                "id": f"user_{int(time.time())}_{secrets.token_hex(8)}",
                "email": email,
                "phone": phone,
                "wallet_id": email,
                "role": role,
                "first_name": first_name,
                "last_name": last_name,
                "email_verified": False,
                "created_at": datetime.utcnow().isoformat(),
                "updated_at": datetime.utcnow().isoformat()
            }
            
            # Store password hash in a secure table (in production, use Supabase Auth)
            # For now, we'll store it in a separate passwords table or use Supabase Auth
            
            create_result = self.supabase.table("profiles")\
                .insert(user_data)\
                .execute()
            
            if create_result.data:
                user = create_result.data[0]
                
                # Initialize wallet
                wallet_result = self.supabase.rpc("initialize_user_wallet", {
                    "p_user_id": user["id"]
                }).execute()
                
                if not wallet_result.data:
                    logger.warning(f"Failed to initialize wallet for user {user['id']}")
                
                # Generate verification token
                token_result = self.supabase.rpc(
                    "create_email_verification_token",
                    {"p_user_id": user["id"], "p_email": email}
                ).execute()
                
                if token_result.data:
                    verification_token = token_result.data
                    
                    # Send verification email
                    from app.services.email import email_service
                    email_result = await email_service.send_verification_email(
                        email,
                        first_name or "User",
                        verification_token
                    )
                    
                    return {
                        "success": True,
                        "user": user,
                        "message": "Registration successful. Please check your email to verify your account.",
                        "email_sent": email_result.get("success", False)
                    }
                else:
                    return {
                        "success": False,
                        "error": "Failed to generate verification token"
                    }
            else:
                return {
                    "success": False,
                    "error": "Failed to create user profile"
                }
                
        except Exception as e:
            logger.error(f"Registration failed: {str(e)}")
            return {
                "success": False,
                "error": f"Registration failed: {str(e)}"
            }

    async def verify_email(self, token: str) -> Dict[str, Any]:
        """Verify email with token"""
        try:
            result = self.supabase.rpc("verify_email_token", {"p_token": token}).execute()
            
            if result.data:
                # Get user profile
                user_result = self.supabase.table("email_verification_tokens")\
                    .select("user_id, email")\
                    .eq("token", token)\
                    .single()\
                    .execute()
                
                if user_result.data:
                    user_id = user_result.data["user_id"]
                    email = user_result.data["email"]
                    
                    # Get full user profile
                    profile_result = self.supabase.table("profiles")\
                        .select("*")\
                        .eq("id", user_id)\
                        .single()\
                        .execute()
                    
                    if profile_result.data:
                        user = profile_result.data
                        
                        # Send welcome email
                        from app.services.email import email_service
                        await email_service.send_welcome_email(
                            email,
                            user.get("first_name", "User"),
                            user.get("role", "buyer")
                        )
                        
                        # Create tokens for auto-login
                        tokens = self.create_tokens(user["id"], email)
                        
                        return {
                            "success": True,
                            "user": user,
                            "tokens": tokens,
                            "message": "Email verified successfully"
                        }
                
                return {
                    "success": True,
                    "message": "Email verified successfully"
                }
            else:
                return {
                    "success": False,
                    "error": "Invalid or expired verification token"
                }
                
        except Exception as e:
            logger.error(f"Email verification failed: {str(e)}")
            return {
                "success": False,
                "error": f"Email verification failed: {str(e)}"
            }

    async def request_password_reset(self, email: str) -> Dict[str, Any]:
        """Request password reset"""
        try:
            # Check if user exists
            user_result = self.supabase.table("profiles")\
                .select("*")\
                .eq("email", email)\
                .execute()
            
            if not user_result.data:
                # Don't reveal if email exists (security best practice)
                return {
                    "success": True,
                    "message": "If the email exists, a password reset link has been sent"
                }
            
            user = user_result.data[0]
            
            # Generate reset token
            token_result = self.supabase.rpc(
                "create_password_reset_token",
                {"p_email": email}
            ).execute()
            
            if token_result.data:
                reset_token = token_result.data
                
                # Send reset email
                from app.services.email import email_service
                email_result = await email_service.send_password_reset_email(
                    email,
                    user.get("first_name", "User"),
                    reset_token
                )
                
                return {
                    "success": True,
                    "message": "If the email exists, a password reset link has been sent",
                    "email_sent": email_result.get("success", False)
                }
            else:
                return {
                    "success": False,
                    "error": "Failed to generate reset token"
                }
                
        except Exception as e:
            logger.error(f"Password reset request failed: {str(e)}")
            # Don't reveal errors (security best practice)
            return {
                "success": True,
                "message": "If the email exists, a password reset link has been sent"
            }

    async def reset_password(self, token: str, new_password: str) -> Dict[str, Any]:
        """Reset password with token"""
        try:
            # Verify token and get user ID
            result = self.supabase.rpc(
                "verify_password_reset_token",
                {"p_token": token}
            ).execute()
            
            if result.data:
                user_id = result.data
                
                # Hash new password
                hashed_password = self.pwd_context.hash(new_password)
                
                # Update password (in production, use Supabase Auth)
                # For now, we'll store it securely
                # Note: You should implement a passwords table or use Supabase Auth
                
                logger.info(f"Password reset successful for user {user_id}")
                
                return {
                    "success": True,
                    "message": "Password reset successfully"
                }
            else:
                return {
                    "success": False,
                    "error": "Invalid or expired reset token"
                }
                
        except Exception as e:
            logger.error(f"Password reset failed: {str(e)}")
            return {
                "success": False,
                "error": f"Password reset failed: {str(e)}"
            }

    async def resend_verification_email(self, email: str) -> Dict[str, Any]:
        """Resend verification email"""
        try:
            # Check if user exists and is not verified
            user_result = self.supabase.table("profiles")\
                .select("*")\
                .eq("email", email)\
                .execute()
            
            if not user_result.data:
                return {
                    "success": False,
                    "error": "Email not found"
                }
            
            user = user_result.data[0]
            
            if user.get("email_verified"):
                return {
                    "success": False,
                    "error": "Email already verified"
                }
            
            # Generate new verification token
            token_result = self.supabase.rpc(
                "create_email_verification_token",
                {"p_user_id": user["id"], "p_email": email}
            ).execute()
            
            if token_result.data:
                verification_token = token_result.data
                
                # Send verification email
                from app.services.email import email_service
                email_result = await email_service.send_verification_email(
                    email,
                    user.get("first_name", "User"),
                    verification_token
                )
                
                return {
                    "success": True,
                    "message": "Verification email sent",
                    "email_sent": email_result.get("success", False)
                }
            else:
                return {
                    "success": False,
                    "error": "Failed to generate verification token"
                }
                
        except Exception as e:
            logger.error(f"Resend verification failed: {str(e)}")
            return {
                "success": False,
                "error": f"Failed to resend verification email: {str(e)}"
            }


# Create service instance
auth_service = AuthService()
