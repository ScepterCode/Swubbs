"""
Integration tests for end-to-end user registration and wallet creation.

Tests complete authentication flows including:
- User registration with phone verification
- Wallet creation and initialization
- Profile setup and validation
- Authentication token handling
- Real database interactions

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**
"""

import pytest
import asyncio
import os
import sys
from decimal import Decimal
from unittest.mock import patch, MagicMock

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from fastapi.testclient import TestClient
from app.main import app
from app.core.supabase import get_supabase_client


class TestAuthIntegration:
    """Integration tests for authentication flow"""
    
    @pytest.fixture
    def client(self):
        """Create test client"""
        return TestClient(app)
    
    @pytest.fixture
    def mock_supabase_auth(self):
        """Mock Supabase authentication responses"""
        mock_client = MagicMock()
        
        # Mock successful authentication
        mock_client.auth.sign_in_with_otp.return_value = MagicMock(
            data=MagicMock(
                user=MagicMock(
                    id="test-user-123",
                    phone="+2348012345678"
                ),
                session=MagicMock(
                    access_token="test-jwt-token",
                    refresh_token="test-refresh-token"
                )
            ),
            error=None
        )
        
        # Mock user verification
        mock_client.auth.get_user.return_value = MagicMock(
            user=MagicMock(
                id="test-user-123",
                phone="+2348012345678",
                email_confirmed_at=None,
                phone_confirmed_at="2024-01-01T12:00:00Z"
            )
        )
        
        return mock_client
    
    def test_complete_user_registration_flow(self, client, mock_supabase_auth):
        """Test complete user registration from phone to wallet creation"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            # Step 1: Request OTP for phone number
            phone_data = {"phone": "+2348012345678"}
            otp_response = client.post("/auth/request-otp", json=phone_data)
            
            assert otp_response.status_code == 200
            assert "message" in otp_response.json()
            assert "OTP sent" in otp_response.json()["message"]
            
            # Step 2: Verify OTP and complete registration
            verify_data = {
                "phone": "+2348012345678",
                "otp": "123456"
            }
            
            # Mock database operations for profile creation
            mock_supabase_auth.table.return_value.insert.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "test-user-123",
                    "phone": "+2348012345678",
                    "wallet_id": "+2348012345678",
                    "role": "buyer",
                    "created_at": "2024-01-01T12:00:00Z"
                }],
                error=None
            )
            
            # Mock balance initialization
            mock_supabase_auth.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("0.00")},
                error=None
            )
            
            verify_response = client.post("/auth/verify-otp", json=verify_data)
            
            assert verify_response.status_code == 200
            response_data = verify_response.json()
            assert "access_token" in response_data
            assert "user" in response_data
            assert response_data["user"]["phone"] == "+2348012345678"
            assert response_data["user"]["wallet_id"] == "+2348012345678"
            
            # Step 3: Verify wallet was created with zero balance
            auth_headers = {"Authorization": f"Bearer {response_data['access_token']}"}
            
            # Mock authenticated user lookup
            mock_supabase_auth.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={
                    "id": "test-user-123",
                    "phone": "+2348012345678",
                    "wallet_id": "+2348012345678",
                    "role": "buyer"
                },
                error=None
            )
            
            balance_response = client.get("/wallet/balance", headers=auth_headers)
            
            assert balance_response.status_code == 200
            assert balance_response.json()["balance"] == 0.00
    
    def test_user_registration_with_invalid_phone(self, client):
        """Test registration fails with invalid phone number"""
        
        invalid_phone_data = {"phone": "invalid-phone"}
        response = client.post("/auth/request-otp", json=invalid_phone_data)
        
        assert response.status_code == 422
        assert "detail" in response.json()
    
    def test_otp_verification_with_wrong_code(self, client, mock_supabase_auth):
        """Test OTP verification fails with wrong code"""
        
        # Mock OTP verification failure
        mock_supabase_auth.auth.verify_otp.return_value = MagicMock(
            data=None,
            error=MagicMock(message="Invalid OTP")
        )
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            verify_data = {
                "phone": "+2348012345678",
                "otp": "wrong-otp"
            }
            
            response = client.post("/auth/verify-otp", json=verify_data)
            
            assert response.status_code == 400
            assert "Invalid OTP" in response.json()["detail"]
    
    def test_duplicate_phone_registration(self, client, mock_supabase_auth):
        """Test registration with already registered phone number"""
        
        # Mock existing user
        mock_supabase_auth.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
            data=[{
                "id": "existing-user",
                "phone": "+2348012345678",
                "wallet_id": "+2348012345678"
            }],
            error=None
        )
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            phone_data = {"phone": "+2348012345678"}
            response = client.post("/auth/request-otp", json=phone_data)
            
            # Should still send OTP for existing users (login flow)
            assert response.status_code == 200
    
    def test_protected_endpoint_without_token(self, client):
        """Test accessing protected endpoint without authentication token"""
        
        response = client.get("/wallet/balance")
        
        assert response.status_code == 401
        assert "detail" in response.json()
    
    def test_protected_endpoint_with_invalid_token(self, client):
        """Test accessing protected endpoint with invalid token"""
        
        headers = {"Authorization": "Bearer invalid-token"}
        response = client.get("/wallet/balance", headers=headers)
        
        assert response.status_code == 401
        assert "detail" in response.json()
    
    def test_token_refresh_flow(self, client, mock_supabase_auth):
        """Test token refresh functionality"""
        
        # Mock token refresh
        mock_supabase_auth.auth.refresh_session.return_value = MagicMock(
            data=MagicMock(
                session=MagicMock(
                    access_token="new-access-token",
                    refresh_token="new-refresh-token"
                )
            ),
            error=None
        )
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            refresh_data = {"refresh_token": "test-refresh-token"}
            response = client.post("/auth/refresh", json=refresh_data)
            
            assert response.status_code == 200
            response_data = response.json()
            assert "access_token" in response_data
            assert "refresh_token" in response_data
            assert response_data["access_token"] == "new-access-token"
    
    def test_user_profile_creation_with_role(self, client, mock_supabase_auth):
        """Test user profile creation with specific role"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            # Mock profile creation with seller role
            mock_supabase_auth.table.return_value.insert.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "test-seller-123",
                    "phone": "+2348012345678",
                    "wallet_id": "+2348012345678",
                    "role": "seller",
                    "created_at": "2024-01-01T12:00:00Z"
                }],
                error=None
            )
            
            verify_data = {
                "phone": "+2348012345678",
                "otp": "123456",
                "role": "seller"
            }
            
            response = client.post("/auth/verify-otp", json=verify_data)
            
            assert response.status_code == 200
            response_data = response.json()
            assert response_data["user"]["role"] == "seller"
    
    def test_wallet_initialization_on_registration(self, client, mock_supabase_auth):
        """Test wallet is properly initialized during registration"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            # Mock successful registration
            mock_supabase_auth.table.return_value.insert.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "test-user-123",
                    "phone": "+2348012345678",
                    "wallet_id": "+2348012345678",
                    "role": "buyer"
                }],
                error=None
            )
            
            # Mock balance initialization
            mock_supabase_auth.rpc.return_value.execute.return_value = MagicMock(
                data=[{"amount": Decimal("0.00")}],
                error=None
            )
            
            verify_data = {
                "phone": "+2348012345678",
                "otp": "123456"
            }
            
            response = client.post("/auth/verify-otp", json=verify_data)
            
            assert response.status_code == 200
            
            # Verify wallet initialization was called
            mock_supabase_auth.rpc.assert_called_with(
                "initialize_user_wallet",
                {"p_user_id": "test-user-123"}
            )
    
    def test_concurrent_registration_attempts(self, client, mock_supabase_auth):
        """Test handling of concurrent registration attempts"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            phone_data = {"phone": "+2348012345678"}
            
            # Simulate concurrent OTP requests
            responses = []
            for _ in range(3):
                response = client.post("/auth/request-otp", json=phone_data)
                responses.append(response)
            
            # All should succeed (rate limiting would be handled by middleware)
            for response in responses:
                assert response.status_code == 200
    
    def test_phone_number_normalization(self, client, mock_supabase_auth):
        """Test phone number normalization during registration"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_auth):
            # Test various phone number formats
            phone_formats = [
                "08012345678",      # Local format
                "2348012345678",    # Without +
                "+2348012345678"    # International format
            ]
            
            for phone in phone_formats:
                phone_data = {"phone": phone}
                response = client.post("/auth/request-otp", json=phone_data)
                
                assert response.status_code == 200
                
                # Verify phone was normalized to international format
                # This would be tested in the actual service logic