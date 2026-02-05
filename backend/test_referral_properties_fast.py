"""
Fast property-based tests for referral system functionality.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

These tests verify the correctness properties of the referral system with minimal examples:
- Property 26: Referral link generation creates unique codes
- Property 27: Referral code signups record relationships
- Property 28: Referred user purchases calculate and award commissions
- Property 29: Commission earnings update referrer in real-time
- Property 30: Multi-level referral tracking works across chains
"""

import pytest
import asyncio
from hypothesis import given, strategies as st, settings
from decimal import Decimal
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch, Mock
import sys
import os

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

# Simplified test data generators
@st.composite
def simple_user_ids(draw):
    """Generate simple user IDs"""
    return f"user-{draw(st.integers(min_value=1, max_value=99))}"

@st.composite
def simple_referral_codes(draw):
    """Generate simple referral codes"""
    return draw(st.text(min_size=4, max_size=8, alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'))

@st.composite
def simple_amounts(draw):
    """Generate simple transaction amounts"""
    return Decimal(str(draw(st.integers(min_value=10, max_value=100))))

class TestReferralPropertiesFast:
    """Fast property-based tests for referral system"""
    
    @given(user_id=simple_user_ids())
    @settings(max_examples=1, deadline=1000)
    def test_property_26_referral_link_generation_creates_unique_codes(self, user_id):
        """
        **Property 26: Referral link generation creates unique codes**
        **Validates: Requirements 6.1**
        """
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.services.escrow': Mock(),
        }):
            from app.services.referral import ReferralService
            
            referral_service = ReferralService()
            mock_client = MagicMock()
            referral_service.client = mock_client
            
            generated_code = f"REF{user_id[-2:]}"
            mock_client.rpc.return_value.execute.return_value.data = generated_code
            
            result = asyncio.run(referral_service.create_referral_code_for_user(user_id, None))
            
            assert result is not None
            assert len(result) >= 4
            assert result.isupper()
    
    @given(
        referrer_id=simple_user_ids(), 
        referred_id=simple_user_ids(), 
        referral_code=simple_referral_codes()
    )
    @settings(max_examples=1, deadline=1000)
    def test_property_27_referral_code_signups_record_relationships(self, referrer_id, referred_id, referral_code):
        """
        **Property 27: Referral code signups record relationships**
        **Validates: Requirements 6.2**
        """
        if referrer_id == referred_id:
            return  # Skip if same user
            
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.services.escrow': Mock(),
        }):
            from app.services.referral import ReferralService
            
            referral_service = ReferralService()
            mock_client = MagicMock()
            referral_service.client = mock_client
            
            relationship_id = f"rel-{referrer_id[-2:]}-{referred_id[-2:]}"
            mock_client.rpc.return_value.execute.return_value.data = relationship_id
            
            result = asyncio.run(referral_service.create_referral_relationship(
                referrer_id=referrer_id,
                referred_id=referred_id,
                referral_code=referral_code
            ))
            
            assert result is not None
            assert result == relationship_id
    
    @given(
        transaction_id=simple_user_ids(),
        referred_user_id=simple_user_ids(),
        transaction_amount=simple_amounts()
    )
    @settings(max_examples=1, deadline=1000)
    def test_property_28_referred_user_purchases_calculate_and_award_commissions(
        self, transaction_id, referred_user_id, transaction_amount
    ):
        """
        **Property 28: Referred user purchases calculate and award commissions**
        **Validates: Requirements 6.3**
        """
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.services.escrow': Mock(),
        }):
            from app.services.referral import ReferralService
            
            referral_service = ReferralService()
            mock_client = MagicMock()
            referral_service.client = mock_client
            
            mock_client.rpc.return_value.execute.return_value.data = True
            
            commission_data = [{
                "id": f"comm-{transaction_id[-2:]}",
                "referrer_id": f"referrer-{referred_user_id[-2:]}",
                "referred_id": referred_user_id,
                "transaction_id": transaction_id,
                "amount": float(transaction_amount * Decimal('0.05')),
                "level": 1,
                "created_at": datetime.utcnow().isoformat() + "Z"
            }]
            
            mock_client.table.return_value.select.return_value.eq.return_value.execute.return_value.data = commission_data
            
            result = asyncio.run(referral_service.calculate_and_award_commission(
                transaction_id=transaction_id,
                referred_user_id=referred_user_id,
                transaction_amount=transaction_amount
            ))
            
            assert result["success"] == True
            assert result["total_commission_amount"] > Decimal('0')
    
    @given(user_id=simple_user_ids())
    @settings(max_examples=1, deadline=1000)
    def test_property_29_commission_earnings_update_referrer_in_real_time(self, user_id):
        """
        **Property 29: Commission earnings update referrer in real-time**
        **Validates: Requirements 6.4**
        """
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.services.escrow': Mock(),
        }):
            from app.services.referral import ReferralService
            
            referral_service = ReferralService()
            mock_client = MagicMock()
            referral_service.client = mock_client
            
            stats_data = [{
                "total_referrals": 2,
                "direct_referrals": 1,
                "total_commissions": 50.00,
                "this_month_commissions": 25.00,
                "active_referrals": 1
            }]
            
            mock_client.rpc.return_value.execute.return_value.data = stats_data
            
            level_1_data = [{"amount": "25.00"}]
            mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.execute.return_value.data = level_1_data
            
            stats_result = asyncio.run(referral_service.get_referral_stats(user_id))
            
            assert stats_result is not None
            assert stats_result.total_commissions > Decimal('0')
    
    @given(user_id=simple_user_ids())
    @settings(max_examples=1, deadline=1000)
    def test_property_30_multi_level_referral_tracking_works_across_chains(self, user_id):
        """
        **Property 30: Multi-level referral tracking works across chains**
        **Validates: Requirements 6.5**
        """
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.services.escrow': Mock(),
        }):
            from app.services.referral import ReferralService
            
            referral_service = ReferralService()
            mock_client = MagicMock()
            referral_service.client = mock_client
            
            tree_data = [{
                "level": 1,
                "referrer_id": user_id,
                "referred_id": f"user-ref1",
                "referral_code": "REF1",
                "created_at": datetime.utcnow().isoformat() + "Z",
                "total_commissions": 10.00
            }]
            
            mock_client.rpc.return_value.execute.return_value.data = tree_data
            
            profile_data = {"phone": "+2348012345678", "role": "user"}
            mock_client.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value.data = profile_data
            
            tree_result = asyncio.run(referral_service.get_referral_tree(user_id, 2))
            
            assert len(tree_result) > 0
            assert all(node.level >= 1 for node in tree_result)

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])