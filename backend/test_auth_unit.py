"""
Unit tests for authentication and authorization flows.

Tests core authentication functionality including:
- JWT token verification and validation
- User profile creation and management
- Phone number validation and OTP handling
- Authorization middleware and decorators
- Session management

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 10.1**
"""

import pytest
import asyncio
from unittest.mock import AsyncMock, MagicMock, patch
import sys
import os
import jwt
from datetime import datetime, timedelta

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from core.auth import AuthService, verify_token, get_current_user
from core.exceptions import InvalidTokenError, UserNotFoundError, InvalidPhoneError
from models.wallet import UserProfile


class TestAuthService:
    """Unit tests for AuthService"""
    
    @pytest.fixture
    def mock_supabase(self):
        """Mock Supabase client"""
        mock = MagicMock()
        mock.auth = MagicMock()
        mock.table.return_value = mock
        mock.select.return_value = mock
        mock.eq.return_value = mock
        mock.single.return_value = mock
        mock.execute.return_value = mock
        mock.insert.return_value = mock
        mock.update.return_value = mock
        return mock
    
    @pytest.fixture
    def auth_service(self, mock_supabase):
        """Create AuthService instance with mocked dependencies"""
        with patch('core.auth.get_supabase_client', return_value=mock_supabase):
            return AuthService()
    
    def test_verify_valid_jwt_token(self, auth_service, mock_supabase):
        """Test JWT token verification with valid token"""
        # Arrange
        user_id = "user-123"
        token_payload = {
            "sub": user_id,
            "exp": datetime.utcnow() + timedelta(hours=1),
            "iat": datetime.utcnow()
        }
        
        # Mock Supabase JWT verification
        mock_supabase.auth.get_user.return_value.user = MagicMock(id=user_id)
        
        # Act
        with patch('jwt.decode', return_value=token_payload):
            result = asyncio.run(auth_service.verify_token("valid-jwt-token"))
        
        # Assert
        assert result["sub"] == user_id
        assert "exp" in result
        assert "iat" in result
    
    def test_verify_expired_jwt_token(self, auth_service):
        """Test JWT token verification with expired token"""
        # Arrange
        expired_token = "expired-jwt-token"
        
        # Act & Assert
        with patch('jwt.decode', side_effect=jwt.ExpiredSignatureError()):
            with pytest.raises(InvalidTokenError):
                asyncio.run(auth_service.verify_token(expired_token))
    
    def test_verify_invalid_jwt_token(self, auth_service):
        """Test JWT token verification with invalid token"""
        # Arrange
        invalid_token = "invalid-jwt-token"
        
        # Act & Assert
        with patch('jwt.decode', side_effect=jwt.InvalidTokenError()):
            with pytest.raises(InvalidTokenError):
                asyncio.run(auth_service.verify_token(invalid_token))
    
    def test_create_user_profile_valid_phone(self, auth_service, mock_supabase):
        """Test user profile creation with valid phone number"""
        # Arrange
        user_id = "user-123"
        phone = "+2348012345678"
        
        # Mock profile creation
        mock_supabase.execute.return_value.data = [{
            "id": user_id,
            "phone": phone,
            "wallet_id": phone,
            "role": "buyer",
            "created_at": "2024-01-01T00:00:00Z"
        }]
        
        # Act
        result = asyncio.run(auth_service.create_user_profile(user_id, phone))
        
        # Assert
        assert result["id"] == user_id
        assert result["phone"] == phone
        assert result["wallet_id"] == phone
        assert result["role"] == "buyer"
        mock_supabase.insert.assert_called_with({
            "id": user_id,
            "phone": phone,
            "wallet_id": phone,
            "role": "buyer"
        })
    
    def test_create_user_profile_invalid_phone(self, auth_service):
        """Test user profile creation with invalid phone number"""
        # Arrange
        user_id = "user-123"
        invalid_phone = "invalid-phone"
        
        # Act & Assert
        with pytest.raises(InvalidPhoneError):
            asyncio.run(auth_service.create_user_profile(user_id, invalid_phone))
    
    def test_validate_nigerian_phone_number(self, auth_service):
        """Test Nigerian phone number validation"""
        # Valid formats
        valid_phones = [
            "+2348012345678",
            "+2347012345678", 
            "+2349012345678",
            "08012345678",
            "07012345678",
            "09012345678"
        ]
        
        for phone in valid_phones:
            assert auth_service._validate_phone_number(phone) is True
        
        # Invalid formats
        invalid_phones = [
            "+1234567890",  # Wrong country code
            "12345",        # Too short
            "+234801234567890",  # Too long
            "abc123",       # Non-numeric
            ""              # Empty
        ]
        
        for phone in invalid_phones:
            assert auth_service._validate_phone_number(phone) is False
    
    def test_normalize_phone_number(self, auth_service):
        """Test phone number normalization to international format"""
        # Test cases
        test_cases = [
            ("08012345678", "+2348012345678"),
            ("07012345678", "+2347012345678"),
            ("+2348012345678", "+2348012345678"),  # Already normalized
            ("2348012345678", "+2348012345678")    # Missing +
        ]
        
        for input_phone, expected in test_cases:
            result = auth_service._normalize_phone_number(input_phone)
            assert result == expected
    
    def test_get_user_by_phone_exists(self, auth_service, mock_supabase):
        """Test getting user by phone when user exists"""
        # Arrange
        phone = "+2348012345678"
        user_data = {
            "id": "user-123",
            "phone": phone,
            "wallet_id": phone,
            "role": "buyer"
        }
        
        mock_supabase.execute.return_value.data = [user_data]
        
        # Act
        result = asyncio.run(auth_service.get_user_by_phone(phone))
        
        # Assert
        assert result == user_data
        mock_supabase.eq.assert_called_with("phone", phone)
    
    def test_get_user_by_phone_not_exists(self, auth_service, mock_supabase):
        """Test getting user by phone when user doesn't exist"""
        # Arrange
        phone = "+2348012345678"
        mock_supabase.execute.return_value.data = []
        
        # Act
        result = asyncio.run(auth_service.get_user_by_phone(phone))
        
        # Assert
        assert result is None
    
    def test_get_current_user_valid_token(self, auth_service, mock_supabase):
        """Test getting current user with valid token"""
        # Arrange
        user_id = "user-123"
        token = "valid-jwt-token"
        
        # Mock token verification
        with patch.object(auth_service, 'verify_token') as mock_verify:
            mock_verify.return_value = {"sub": user_id}
            
            # Mock user lookup
            user_data = {
                "id": user_id,
                "phone": "+2348012345678",
                "wallet_id": "+2348012345678",
                "role": "buyer"
            }
            mock_supabase.execute.return_value.data = [user_data]
            
            # Act
            result = asyncio.run(get_current_user(token))
            
            # Assert
            assert result == user_data
            mock_verify.assert_called_once_with(token)
    
    def test_get_current_user_invalid_token(self, auth_service):
        """Test getting current user with invalid token"""
        # Arrange
        invalid_token = "invalid-jwt-token"
        
        # Act & Assert
        with patch.object(auth_service, 'verify_token', side_effect=InvalidTokenError()):
            with pytest.raises(InvalidTokenError):
                asyncio.run(get_current_user(invalid_token))
    
    def test_get_current_user_not_found(self, auth_service, mock_supabase):
        """Test getting current user when user not found in database"""
        # Arrange
        user_id = "nonexistent-user"
        token = "valid-jwt-token"
        
        # Mock token verification
        with patch.object(auth_service, 'verify_token') as mock_verify:
            mock_verify.return_value = {"sub": user_id}
            
            # Mock user not found
            mock_supabase.execute.return_value.data = []
            
            # Act & Assert
            with pytest.raises(UserNotFoundError):
                asyncio.run(get_current_user(token))


class TestAuthMiddleware:
    """Unit tests for authentication middleware"""
    
    def test_verify_token_decorator_valid(self):
        """Test verify_token decorator with valid token"""
        # Arrange
        @verify_token
        async def protected_endpoint(current_user):
            return {"message": "success", "user": current_user}
        
        user_data = {"id": "user-123", "role": "buyer"}
        
        # Act
        with patch('core.auth.get_current_user', return_value=user_data):
            result = asyncio.run(protected_endpoint())
        
        # Assert
        assert result["message"] == "success"
        assert result["user"] == user_data
    
    def test_verify_token_decorator_invalid(self):
        """Test verify_token decorator with invalid token"""
        # Arrange
        @verify_token
        async def protected_endpoint(current_user):
            return {"message": "success"}
        
        # Act & Assert
        with patch('core.auth.get_current_user', side_effect=InvalidTokenError()):
            with pytest.raises(InvalidTokenError):
                asyncio.run(protected_endpoint())
    
    def test_role_required_decorator_authorized(self):
        """Test role-based authorization with correct role"""
        # Arrange
        from core.auth import require_role
        
        @require_role("admin")
        async def admin_endpoint(current_user):
            return {"message": "admin access granted"}
        
        admin_user = {"id": "admin-123", "role": "admin"}
        
        # Act
        result = asyncio.run(admin_endpoint(admin_user))
        
        # Assert
        assert result["message"] == "admin access granted"
    
    def test_role_required_decorator_unauthorized(self):
        """Test role-based authorization with incorrect role"""
        # Arrange
        from core.auth import require_role
        
        @require_role("admin")
        async def admin_endpoint(current_user):
            return {"message": "admin access granted"}
        
        regular_user = {"id": "user-123", "role": "buyer"}
        
        # Act & Assert
        with pytest.raises(Exception):  # Should raise authorization error
            asyncio.run(admin_endpoint(regular_user))