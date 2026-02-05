"""
Unit tests for referral calculation and tracking.

Tests core referral functionality including:
- Referral code generation and uniqueness
- Multi-level referral relationship tracking
- Commission calculation and distribution
- Real-time earnings updates
- Referral analytics and performance metrics

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**
"""

import pytest
import asyncio
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
import sys
import os
import string
import random

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from services.referral import ReferralService
from models.referral import ReferralCodeGenerate, CommissionCalculation
from core.exceptions import ReferralNotFoundError, InvalidReferralCodeError


class TestReferralService:
    """Unit tests for ReferralService"""
    
    @pytest.fixture
    def mock_supabase(self):
        """Mock Supabase client"""
        mock = MagicMock()
        mock.table.return_value = mock
        mock.select.return_value = mock
        mock.eq.return_value = mock
        mock.single.return_value = mock
        mock.execute.return_value = mock
        mock.insert.return_value = mock
        mock.update.return_value = mock
        mock.rpc.return_value = mock
        return mock
    
    @pytest.fixture
    def referral_service(self, mock_supabase):
        """Create ReferralService instance with mocked dependencies"""
        with patch('services.referral.get_supabase_client', return_value=mock_supabase):
            return ReferralService()
    
    def test_generate_referral_code_unique(self, referral_service, mock_supabase):
        """Test referral code generation creates unique codes"""
        # Arrange
        user_id = "user-123"
        
        # Mock code uniqueness check (first call returns existing, second returns none)
        mock_supabase.execute.side_effect = [
            MagicMock(data=[{"referral_code": "EXISTING"}]),  # Code exists
            MagicMock(data=[])  # Code is unique
        ]
        
        # Mock code insertion
        generated_code = "UNIQUE123"
        mock_supabase.insert.return_value.execute.return_value.data = [{
            "referral_code": generated_code,
            "referrer_id": user_id
        }]
        
        # Act
        with patch.object(referral_service, '_generate_code', return_value=generated_code):
            result = asyncio.run(referral_service.generate_referral_code(user_id))
        
        # Assert
        assert result["referral_code"] == generated_code
        assert result["referrer_id"] == user_id
        assert mock_supabase.execute.call_count == 2  # Checked uniqueness twice
    
    def test_generate_code_format(self, referral_service):
        """Test generated code format and characteristics"""
        # Act
        code = referral_service._generate_code()
        
        # Assert
        assert len(code) == 8  # 8 characters
        assert code.isupper()  # All uppercase
        assert all(c in string.ascii_uppercase + string.digits for c in code)
        
        # Test uniqueness across multiple generations
        codes = [referral_service._generate_code() for _ in range(100)]
        assert len(set(codes)) == 100  # All should be unique
    
    def test_record_referral_relationship(self, referral_service, mock_supabase):
        """Test recording referral relationship on signup"""
        # Arrange
        referral_code = "REFER123"
        referred_user_id = "user-new"
        
        # Mock referrer lookup
        referrer_data = {
            "referrer_id": "user-referrer",
            "referral_code": referral_code
        }
        mock_supabase.execute.return_value.data = [referrer_data]
        
        # Mock relationship creation
        mock_supabase.insert.return_value.execute.return_value.data = [{
            "id": "referral-123",
            "referrer_id": "user-referrer",
            "referred_id": referred_user_id,
            "referral_code": referral_code,
            "level": 1
        }]
        
        # Act
        result = asyncio.run(referral_service.record_referral(referral_code, referred_user_id))
        
        # Assert
        assert result["referrer_id"] == "user-referrer"
        assert result["referred_id"] == referred_user_id
        assert result["level"] == 1
        mock_supabase.insert.assert_called_with({
            "referrer_id": "user-referrer",
            "referred_id": referred_user_id,
            "referral_code": referral_code,
            "level": 1,
            "commission_rate": Decimal("0.05")  # 5% default
        })
    
    def test_record_referral_invalid_code(self, referral_service, mock_supabase):
        """Test recording referral with invalid code"""
        # Arrange
        invalid_code = "INVALID"
        referred_user_id = "user-new"
        
        # Mock code not found
        mock_supabase.execute.return_value.data = []
        
        # Act & Assert
        with pytest.raises(InvalidReferralCodeError):
            asyncio.run(referral_service.record_referral(invalid_code, referred_user_id))
    
    def test_calculate_commission_single_level(self, referral_service, mock_supabase):
        """Test commission calculation for single-level referral"""
        # Arrange
        purchase_amount = Decimal("100.00")
        buyer_id = "user-buyer"
        
        # Mock referral relationship
        mock_supabase.execute.return_value.data = [{
            "referrer_id": "user-referrer",
            "level": 1,
            "commission_rate": Decimal("0.05")
        }]
        
        # Mock commission creation
        expected_commission = purchase_amount * Decimal("0.05")  # 5.00
        mock_supabase.insert.return_value.execute.return_value.data = [{
            "id": "commission-123",
            "referrer_id": "user-referrer",
            "amount": expected_commission,
            "level": 1
        }]
        
        # Act
        result = asyncio.run(referral_service.calculate_commission(buyer_id, purchase_amount))
        
        # Assert
        assert len(result) == 1
        assert result[0]["amount"] == expected_commission
        assert result[0]["level"] == 1
    
    def test_calculate_commission_multi_level(self, referral_service, mock_supabase):
        """Test commission calculation for multi-level referrals"""
        # Arrange
        purchase_amount = Decimal("200.00")
        buyer_id = "user-buyer"
        
        # Mock multi-level referral chain
        mock_supabase.execute.return_value.data = [
            {
                "referrer_id": "user-level1",
                "level": 1,
                "commission_rate": Decimal("0.05")  # 5%
            },
            {
                "referrer_id": "user-level2", 
                "level": 2,
                "commission_rate": Decimal("0.03")  # 3%
            },
            {
                "referrer_id": "user-level3",
                "level": 3,
                "commission_rate": Decimal("0.02")  # 2%
            }
        ]
        
        # Mock commission creation
        expected_commissions = [
            {"amount": Decimal("10.00"), "level": 1},  # 200 * 0.05
            {"amount": Decimal("6.00"), "level": 2},   # 200 * 0.03
            {"amount": Decimal("4.00"), "level": 3}    # 200 * 0.02
        ]
        mock_supabase.insert.return_value.execute.return_value.data = expected_commissions
        
        # Act
        result = asyncio.run(referral_service.calculate_commission(buyer_id, purchase_amount))
        
        # Assert
        assert len(result) == 3
        assert result[0]["amount"] == Decimal("10.00")
        assert result[1]["amount"] == Decimal("6.00")
        assert result[2]["amount"] == Decimal("4.00")
    
    def test_get_referral_earnings(self, referral_service, mock_supabase):
        """Test getting referral earnings for user"""
        # Arrange
        referrer_id = "user-referrer"
        
        # Mock earnings data
        mock_supabase.execute.return_value.data = [{
            "total_earnings": Decimal("150.50"),
            "total_referrals": 25,
            "active_referrals": 18,
            "this_month_earnings": Decimal("45.75")
        }]
        
        # Act
        result = asyncio.run(referral_service.get_referral_earnings(referrer_id))
        
        # Assert
        assert result["total_earnings"] == Decimal("150.50")
        assert result["total_referrals"] == 25
        assert result["active_referrals"] == 18
        assert result["this_month_earnings"] == Decimal("45.75")
    
    def test_get_referral_tree(self, referral_service, mock_supabase):
        """Test getting referral tree structure"""
        # Arrange
        referrer_id = "user-referrer"
        
        # Mock referral tree data
        mock_supabase.execute.return_value.data = [
            {
                "referred_id": "user-level1-1",
                "level": 1,
                "total_earnings": Decimal("25.00"),
                "signup_date": "2024-01-01T00:00:00Z"
            },
            {
                "referred_id": "user-level1-2",
                "level": 1, 
                "total_earnings": Decimal("30.00"),
                "signup_date": "2024-01-02T00:00:00Z"
            },
            {
                "referred_id": "user-level2-1",
                "level": 2,
                "total_earnings": Decimal("15.00"),
                "signup_date": "2024-01-03T00:00:00Z"
            }
        ]
        
        # Act
        result = asyncio.run(referral_service.get_referral_tree(referrer_id))
        
        # Assert
        assert len(result) == 3
        level_1_referrals = [r for r in result if r["level"] == 1]
        level_2_referrals = [r for r in result if r["level"] == 2]
        assert len(level_1_referrals) == 2
        assert len(level_2_referrals) == 1
    
    def test_get_commission_history(self, referral_service, mock_supabase):
        """Test getting commission history with pagination"""
        # Arrange
        referrer_id = "user-referrer"
        page = 1
        limit = 10
        
        # Mock commission history
        mock_supabase.execute.return_value.data = [
            {
                "id": "commission-1",
                "amount": Decimal("5.00"),
                "level": 1,
                "transaction_id": "txn-1",
                "created_at": "2024-01-01T00:00:00Z"
            },
            {
                "id": "commission-2",
                "amount": Decimal("3.00"),
                "level": 2,
                "transaction_id": "txn-2", 
                "created_at": "2024-01-02T00:00:00Z"
            }
        ]
        
        # Act
        result = asyncio.run(referral_service.get_commission_history(referrer_id, page, limit))
        
        # Assert
        assert len(result) == 2
        assert result[0]["amount"] == Decimal("5.00")
        assert result[1]["amount"] == Decimal("3.00")
        mock_supabase.range.assert_called_with(0, 9)  # page 1, limit 10
    
    def test_update_referral_performance_metrics(self, referral_service, mock_supabase):
        """Test updating referral performance metrics"""
        # Arrange
        referrer_id = "user-referrer"
        
        # Mock metrics calculation
        mock_supabase.rpc.return_value.execute.return_value.data = [{
            "conversion_rate": Decimal("0.15"),  # 15%
            "average_commission": Decimal("12.50"),
            "top_performing_level": 1,
            "monthly_growth": Decimal("0.08")  # 8%
        }]
        
        # Act
        result = asyncio.run(referral_service.update_performance_metrics(referrer_id))
        
        # Assert
        assert result["conversion_rate"] == Decimal("0.15")
        assert result["average_commission"] == Decimal("12.50")
        assert result["top_performing_level"] == 1
        mock_supabase.rpc.assert_called_with("calculate_referral_metrics", {
            "p_referrer_id": referrer_id
        })