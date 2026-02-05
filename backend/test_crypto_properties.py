"""
Property-based tests for cryptocurrency integration functionality.

These tests validate the correctness properties of the crypto swap system
using Hypothesis to generate test cases across the input space.
"""

import pytest
import asyncio
from decimal import Decimal
from datetime import datetime, timedelta
from hypothesis import given, strategies as st, settings, assume
from hypothesis.strategies import composite
from app.services.crypto import crypto_service
from app.models.crypto import CryptoType, SwapStatus, SwapRequest
from app.services.wallet import wallet_service
from app.core.supabase import supabase_client

# Test data strategies
crypto_currencies = st.sampled_from([
    CryptoType.BITCOIN,
    CryptoType.ETHEREUM, 
    CryptoType.USDT,
    CryptoType.NAIRA,
    CryptoType.SWUBS
])

swap_amounts = st.decimals(
    min_value=Decimal("0.01"),
    max_value=Decimal("10000.00"),
    places=8
)

user_ids = st.uuids().map(str)

@composite
def valid_swap_request(draw):
    """Generate valid swap request data"""
    from_currency = draw(crypto_currencies)
    to_currency = draw(crypto_currencies)
    assume(from_currency != to_currency)  # Ensure different currencies
    
    amount = draw(swap_amounts)
    
    return SwapRequest(
        from_currency=from_currency,
        to_currency=to_currency,
        from_amount=amount,
        user_notes=draw(st.text(max_size=500)) if draw(st.booleans()) else None
    )

class TestCryptoSwapProperties:
    """Property-based tests for crypto swap functionality"""
    
    @pytest.fixture(autouse=True)
    def setup_test_data(self):
        """Set up test data before each test"""
        self.test_user_id = "test-user-crypto-123"
        # Clean up any existing test data
        try:
            supabase_client.service_client.table("crypto_swaps").delete().eq("user_id", self.test_user_id).execute()
            supabase_client.service_client.table("balances").delete().eq("user_id", self.test_user_id).execute()
        except:
            pass
    
    @given(
        from_currency=crypto_currencies,
        to_currency=crypto_currencies,
        amount=swap_amounts
    )
    @settings(max_examples=50, deadline=30000)
    def test_property_36_crypto_swap_initiation_fetches_current_exchange_rates(
        self, from_currency, to_currency, amount
    ):
        """
        **Property 36: Crypto swap initiation fetches current exchange rates**
        **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
        
        GIVEN any valid currency pair and amount
        WHEN a swap quote is requested
        THEN current exchange rates are fetched and used in the quote
        """
        assume(from_currency != to_currency)
        assume(amount >= Decimal("0.01"))
        
        async def test_logic():
            # Get a swap quote
            quote = await crypto_service.get_swap_quote(from_currency, to_currency, amount)
            
            if quote is not None:
                # Verify quote contains exchange rate information
                assert quote.exchange_rate > 0, "Exchange rate must be positive"
                assert quote.from_currency == from_currency, "From currency must match request"
                assert quote.to_currency == to_currency, "To currency must match request"
                assert quote.from_amount == amount, "From amount must match request"
                assert quote.to_amount > 0, "To amount must be positive"
                
                # Verify quote has expiration (rates are time-sensitive)
                expires_at = datetime.fromisoformat(quote.expires_at.replace('Z', '+00:00'))
                now = datetime.utcnow().replace(tzinfo=expires_at.tzinfo)
                assert expires_at > now, "Quote must have future expiration"
                
                # Verify rate calculation consistency
                expected_gross = amount * quote.exchange_rate
                actual_with_fee = quote.to_amount + quote.fee_amount
                # Allow small rounding differences
                assert abs(expected_gross - actual_with_fee) < Decimal("0.01"), \
                    "Rate calculation must be consistent with amounts"
        
        asyncio.run(test_logic())
    
    @given(swap_request=valid_swap_request())
    @settings(max_examples=30, deadline=45000)
    def test_property_37_swap_confirmation_executes_trade_via_external_api(
        self, swap_request
    ):
        """
        **Property 37: Swap confirmation executes trade via external API**
        **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
        
        GIVEN a valid swap request
        WHEN the swap is executed
        THEN the trade is processed via appropriate external API or internal system
        """
        async def test_logic():
            # Set up test user with sufficient balance if swapping from SWUBS
            if swap_request.from_currency == CryptoType.SWUBS:
                # Ensure user has sufficient balance
                await wallet_service.update_balance(self.test_user_id, swap_request.from_amount + Decimal("100"))
            
            # Execute the swap
            result = await crypto_service.execute_swap(self.test_user_id, swap_request)
            
            # Verify swap execution result
            assert result is not None, "Swap execution must return a result"
            assert hasattr(result, 'success'), "Result must have success indicator"
            assert hasattr(result, 'status'), "Result must have status"
            assert hasattr(result, 'message'), "Result must have message"
            
            if result.success:
                # Verify successful swap properties
                assert result.swap_id is not None, "Successful swap must have swap ID"
                assert result.status in [SwapStatus.COMPLETED, SwapStatus.PROCESSING], \
                    "Successful swap must have appropriate status"
                
                # Verify swap record was created
                swap_record = await crypto_service.get_swap_by_id(result.swap_id, self.test_user_id)
                assert swap_record is not None, "Swap record must be created"
                assert swap_record.from_currency == swap_request.from_currency
                assert swap_record.to_currency == swap_request.to_currency
                assert swap_record.from_amount == swap_request.from_amount
                
                # For external swaps, verify external ID is set
                if (swap_request.from_currency != CryptoType.SWUBS and 
                    swap_request.to_currency != CryptoType.SWUBS):
                    # External swap should have external_id or be processing
                    assert (swap_record.external_id is not None or 
                           swap_record.status == SwapStatus.PROCESSING), \
                        "External swaps must have external ID or be processing"
            else:
                # Verify failed swap properties
                assert result.status == SwapStatus.FAILED, "Failed swap must have failed status"
                assert len(result.message) > 0, "Failed swap must have error message"
        
        asyncio.run(test_logic())
    
    @given(
        from_currency=crypto_currencies,
        to_currency=crypto_currencies,
        amount=swap_amounts
    )
    @settings(max_examples=40, deadline=45000)
    def test_property_38_completed_swaps_update_user_balance_accordingly(
        self, from_currency, to_currency, amount
    ):
        """
        **Property 38: Completed swaps update user balance accordingly**
        **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
        
        GIVEN a completed swap
        WHEN the swap involves SWUBS tokens
        THEN the user's balance is updated correctly
        """
        assume(from_currency != to_currency)
        assume(amount >= Decimal("1.00"))  # Use larger amounts for balance tests
        assume(from_currency == CryptoType.SWUBS or to_currency == CryptoType.SWUBS)
        
        async def test_logic():
            # Get initial balance
            initial_balance = await wallet_service.get_balance(self.test_user_id)
            initial_amount = initial_balance.amount if initial_balance else Decimal("0")
            
            # Set up sufficient balance for SWUBS swaps
            if from_currency == CryptoType.SWUBS:
                required_balance = amount + Decimal("100")  # Extra buffer
                await wallet_service.update_balance(self.test_user_id, required_balance - initial_amount)
                initial_amount = required_balance
            
            # Create swap request
            swap_request = SwapRequest(
                from_currency=from_currency,
                to_currency=to_currency,
                from_amount=amount
            )
            
            # Execute the swap
            result = await crypto_service.execute_swap(self.test_user_id, swap_request)
            
            if result.success and result.status == SwapStatus.COMPLETED:
                # Get final balance
                final_balance = await wallet_service.get_balance(self.test_user_id)
                final_amount = final_balance.amount if final_balance else Decimal("0")
                
                if from_currency == CryptoType.SWUBS:
                    # Balance should decrease by the swap amount
                    expected_final = initial_amount - amount
                    assert abs(final_amount - expected_final) < Decimal("0.01"), \
                        f"Balance should decrease by {amount}, was {initial_amount}, now {final_amount}"
                
                elif to_currency == CryptoType.SWUBS:
                    # Balance should increase by the received amount
                    # Get the actual received amount from the swap record
                    swap_record = await crypto_service.get_swap_by_id(result.swap_id, self.test_user_id)
                    if swap_record:
                        expected_final = initial_amount + swap_record.to_amount
                        assert abs(final_amount - expected_final) < Decimal("0.01"), \
                            f"Balance should increase by {swap_record.to_amount}, was {initial_amount}, now {final_amount}"
        
        asyncio.run(test_logic())
    
    @given(
        from_currency=crypto_currencies,
        to_currency=crypto_currencies,
        amount=swap_amounts
    )
    @settings(max_examples=30, deadline=30000)
    def test_property_39_swap_history_stores_for_user_reference(
        self, from_currency, to_currency, amount
    ):
        """
        **Property 39: Swap history stores for user reference**
        **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
        
        GIVEN any swap execution
        WHEN the swap is processed
        THEN the swap details are stored in history for user reference
        """
        assume(from_currency != to_currency)
        assume(amount >= Decimal("0.01"))
        
        async def test_logic():
            # Set up balance if needed
            if from_currency == CryptoType.SWUBS:
                await wallet_service.update_balance(self.test_user_id, amount + Decimal("100"))
            
            # Get initial history count
            initial_history, initial_count = await crypto_service.get_swap_history(self.test_user_id)
            
            # Create and execute swap
            swap_request = SwapRequest(
                from_currency=from_currency,
                to_currency=to_currency,
                from_amount=amount,
                user_notes="Test swap for history validation"
            )
            
            result = await crypto_service.execute_swap(self.test_user_id, swap_request)
            
            # Verify swap was recorded in history
            final_history, final_count = await crypto_service.get_swap_history(self.test_user_id)
            
            assert final_count == initial_count + 1, "History count should increase by 1"
            assert len(final_history) == len(initial_history) + 1, "History list should have one more item"
            
            # Find the new swap in history
            new_swap = None
            for swap in final_history:
                if swap.id == result.swap_id:
                    new_swap = swap
                    break
            
            assert new_swap is not None, "New swap must be found in history"
            assert new_swap.user_id == self.test_user_id, "Swap must belong to correct user"
            assert new_swap.from_currency == from_currency, "From currency must be preserved"
            assert new_swap.to_currency == to_currency, "To currency must be preserved"
            assert new_swap.from_amount == amount, "From amount must be preserved"
            
            # Verify metadata is preserved
            if swap_request.user_notes:
                assert new_swap.metadata is not None, "Metadata should be preserved"
                assert new_swap.metadata.get('user_notes') == swap_request.user_notes, \
                    "User notes should be preserved in metadata"
        
        asyncio.run(test_logic())
    
    @given(
        from_currency=crypto_currencies,
        to_currency=crypto_currencies,
        amount=swap_amounts
    )
    @settings(max_examples=20, deadline=30000)
    def test_property_40_external_api_failures_return_error_without_affecting_balance(
        self, from_currency, to_currency, amount
    ):
        """
        **Property 40: External API failures return error without affecting balance**
        **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
        
        GIVEN an external API failure scenario
        WHEN a swap fails due to external issues
        THEN an error is returned and user balance remains unchanged
        """
        assume(from_currency != to_currency)
        assume(amount >= Decimal("0.01"))
        
        async def test_logic():
            # Set up initial balance
            initial_balance_amount = Decimal("1000.00")
            await wallet_service.update_balance(self.test_user_id, initial_balance_amount)
            
            initial_balance = await wallet_service.get_balance(self.test_user_id)
            assert initial_balance is not None
            assert initial_balance.amount == initial_balance_amount
            
            # Create swap request with invalid/problematic data to potentially trigger failures
            swap_request = SwapRequest(
                from_currency=from_currency,
                to_currency=to_currency,
                from_amount=amount
            )
            
            # Execute swap
            result = await crypto_service.execute_swap(self.test_user_id, swap_request)
            
            # Check final balance
            final_balance = await wallet_service.get_balance(self.test_user_id)
            assert final_balance is not None
            
            if not result.success:
                # If swap failed, balance should be unchanged
                assert final_balance.amount == initial_balance.amount, \
                    "Failed swap must not affect user balance"
                assert result.status == SwapStatus.FAILED, "Failed result must have failed status"
                assert len(result.message) > 0, "Failed result must have error message"
            else:
                # If swap succeeded, balance change should be consistent with swap type
                if from_currency == CryptoType.SWUBS:
                    # Balance should have decreased
                    assert final_balance.amount < initial_balance.amount, \
                        "Successful SWUBS swap should decrease balance"
                elif to_currency == CryptoType.SWUBS:
                    # Balance should have increased
                    assert final_balance.amount > initial_balance.amount, \
                        "Successful swap to SWUBS should increase balance"
                # For external-only swaps, balance should remain the same
                else:
                    assert final_balance.amount == initial_balance.amount, \
                        "External-only swaps should not affect SWUBS balance"
        
        asyncio.run(test_logic())

if __name__ == "__main__":
    # Run the property tests
    pytest.main([__file__, "-v", "--tb=short"])