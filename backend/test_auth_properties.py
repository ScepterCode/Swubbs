"""
Property-based tests for authentication system
**Feature: swubs-web-app**
"""
import pytest
from hypothesis import given, strategies as st, assume, settings
from hypothesis.strategies import text, composite
import re
from unittest.mock import Mock, patch, AsyncMock
import asyncio

from app.core.auth import (
    validate_phone_number,
    normalize_phone_number,
    verify_supabase_jwt,
    create_user_profile,
    lookup_user_by_phone
)

# Custom strategy for generating valid Nigerian phone numbers
@composite
def nigerian_phone_numbers(draw):
    """Generate valid Nigerian phone numbers in various formats"""
    # Nigerian mobile prefixes (70x, 80x, 81x, 90x, 91x)
    prefixes = ['701', '702', '703', '704', '705', '706', '707', '708', '709',
                '801', '802', '803', '804', '805', '806', '807', '808', '809',
                '810', '811', '812', '813', '814', '815', '816', '817', '818', '819',
                '901', '902', '903', '904', '905', '906', '907', '908', '909']
    
    prefix = draw(st.sampled_from(prefixes))
    suffix = draw(st.text(alphabet='0123456789', min_size=7, max_size=7))
    
    # Generate in different formats
    format_choice = draw(st.integers(min_value=0, max_value=2))
    
    if format_choice == 0:
        return f"+234{prefix}{suffix}"
    elif format_choice == 1:
        return f"234{prefix}{suffix}"
    else:
        return f"0{prefix}{suffix}"

@composite
def invalid_phone_numbers(draw):
    """Generate invalid phone numbers"""
    # Too short, too long, wrong country code, invalid prefixes
    invalid_patterns = [
        draw(st.text(alphabet='0123456789', min_size=1, max_size=6)),  # Too short
        draw(st.text(alphabet='0123456789', min_size=15, max_size=20)),  # Too long
        f"+1{draw(st.text(alphabet='0123456789', min_size=10, max_size=10))}",  # US number
        f"0{draw(st.sampled_from(['123', '456', '999']))}{draw(st.text(alphabet='0123456789', min_size=7, max_size=7))}",  # Invalid prefix
        draw(st.text(alphabet='abcdefghijklmnopqrstuvwxyz', min_size=5, max_size=15)),  # Letters
    ]
    
    return draw(st.sampled_from(invalid_patterns))

@composite
def mock_user_data(draw):
    """Generate mock user data for testing"""
    user_id = draw(st.uuids()).hex
    phone = draw(nigerian_phone_numbers())
    role = draw(st.sampled_from(['buyer', 'seller', 'affiliate', 'admin']))
    
    return {
        'user_id': user_id,
        'phone': normalize_phone_number(phone),
        'role': role,
        'email': f"user{user_id[:8]}@example.com"
    }

class TestAuthenticationProperties:
    """Property-based tests for authentication system"""
    
    @given(nigerian_phone_numbers())
    @settings(max_examples=2)
    def test_property_1_valid_phone_numbers_are_recognized(self, phone):
        """
        **Feature: swubs-web-app, Property 1: Valid phone numbers receive OTP codes**
        **Validates: Requirements 1.1, 1.2, 1.3**
        
        For any valid Nigerian phone number, the validation function should return True
        """
        assert validate_phone_number(phone) == True
    
    @given(invalid_phone_numbers())
    @settings(max_examples=2)
    def test_property_1_invalid_phone_numbers_are_rejected(self, phone):
        """
        **Feature: swubs-web-app, Property 1: Valid phone numbers receive OTP codes**
        **Validates: Requirements 1.1, 1.2, 1.3**
        
        For any invalid phone number, the validation function should return False
        """
        assume(phone is not None and phone != "")
        assert validate_phone_number(phone) == False
    
    @given(nigerian_phone_numbers())
    @settings(max_examples=2)
    def test_property_2_phone_normalization_consistency(self, phone):
        """
        **Feature: swubs-web-app, Property 2: Valid credentials authenticate successfully**
        **Validates: Requirements 1.1, 1.2, 1.3**
        
        For any valid phone number, normalization should produce consistent +234 format
        """
        normalized = normalize_phone_number(phone)
        
        # Should always start with +234
        assert normalized.startswith('+234')
        
        # Should be exactly 14 characters long (+234 + 10 digits)
        assert len(normalized) == 14
        
        # Should contain only digits after +234
        assert normalized[4:].isdigit()
        
        # Normalizing twice should give same result (idempotent)
        assert normalize_phone_number(normalized) == normalized
    
    @pytest.mark.asyncio
    @given(mock_user_data())
    @settings(max_examples=2)
    async def test_property_3_phone_verification_creates_wallet(self, user_data):
        """
        **Feature: swubs-web-app, Property 3: Phone verification creates wallet with matching ID**
        **Validates: Requirements 1.1, 1.2, 1.3**
        
        For any user with valid phone, profile creation should create wallet with phone as ID
        """
        with patch('app.core.supabase.supabase_client') as mock_supabase:
            # Mock successful profile creation
            mock_service_client = Mock()
            mock_supabase.service_client = mock_service_client
            
            # Mock profile insert
            profile_result = Mock()
            profile_result.data = [{
                'id': user_data['user_id'],
                'phone': user_data['phone'],
                'wallet_id': user_data['phone'],  # Wallet ID should match phone
                'role': user_data['role']
            }]
            mock_service_client.table.return_value.insert.return_value.execute.return_value = profile_result
            
            # Mock balance insert
            balance_result = Mock()
            balance_result.data = [{'user_id': user_data['user_id'], 'amount': 0.00}]
            mock_service_client.table.return_value.insert.return_value.execute.return_value = balance_result
            
            # Test profile creation
            profile = await create_user_profile(
                user_id=user_data['user_id'],
                phone=user_data['phone'],
                role=user_data['role']
            )
            
            # Verify wallet_id matches phone
            assert profile['wallet_id'] == user_data['phone']
            assert profile['phone'] == user_data['phone']
            assert profile['id'] == user_data['user_id']
    
    @pytest.mark.asyncio
    @given(st.text(min_size=10, max_size=100))
    @settings(max_examples=2)
    async def test_property_2_invalid_tokens_fail_authentication(self, invalid_token):
        """
        **Feature: swubs-web-app, Property 2: Valid credentials authenticate successfully**
        **Validates: Requirements 1.1, 1.2, 1.3**
        
        For any invalid token, authentication should fail with appropriate error
        """
        assume(not invalid_token.startswith('eyJ'))  # Avoid accidentally valid JWT format
        
        with patch('app.core.supabase.supabase_client') as mock_supabase:
            # Mock Supabase client to raise exception for invalid token
            mock_client = Mock()
            mock_supabase.client = mock_client
            mock_client.auth.get_user.side_effect = Exception("Invalid token")
            
            # Test that invalid token raises authentication error
            with pytest.raises(Exception):  # Should raise AuthenticationError
                await verify_supabase_jwt(invalid_token)
    
    @pytest.mark.asyncio
    @given(nigerian_phone_numbers())
    @settings(max_examples=2)
    async def test_property_phone_lookup_consistency(self, phone):
        """
        For any valid phone number, lookup should work consistently with normalization
        """
        normalized_phone = normalize_phone_number(phone)
        
        with patch('app.core.supabase.supabase_client') as mock_supabase:
            # Mock successful lookup
            mock_service_client = Mock()
            mock_supabase.service_client = mock_service_client
            
            lookup_result = Mock()
            lookup_result.data = [{
                'id': 'test-user-id',
                'phone': normalized_phone,
                'wallet_id': normalized_phone,
                'role': 'buyer'
            }]
            mock_service_client.table.return_value.select.return_value.eq.return_value.execute.return_value = lookup_result
            
            # Test lookup with original phone format
            user = await lookup_user_by_phone(phone)
            
            # Should find user regardless of input format
            assert user is not None
            assert user['phone'] == normalized_phone

if __name__ == "__main__":
    # Run the tests
    pytest.main([__file__, "-v"])