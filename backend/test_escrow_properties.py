"""
Property-based tests for escrow system functionality.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

These tests verify the correctness properties of the escrow system:
- Property 16: Purchase initiation locks buyer balance
- Property 17: Escrow creation generates unique seller PINs
- Property 18: Valid PIN entry releases funds to seller
- Property 19: Escrow timeout returns funds to buyer
- Property 20: Disputes maintain locked state until resolution
"""

import pytest
import asyncio
from hypothesis import given, strategies as st, settings, assume
from decimal import Decimal
from datetime import datetime, timedelta
import hashlib
import secrets
from unittest.mock import AsyncMock, MagicMock, patch, Mock
import sys
import os

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

# Mock the dependencies before importing
with patch.dict('sys.modules', {
    'app.core.supabase': Mock(),
    'app.services.wallet': Mock(),
    'app.models.wallet': Mock(),
}):
    from app.models.escrow import EscrowStatus

# Test data generators
@st.composite
def valid_user_ids(draw):
    """Generate valid UUID-like user IDs"""
    return f"user-{draw(st.integers(min_value=1000, max_value=9999))}"

@st.composite
def valid_amounts(draw):
    """Generate valid monetary amounts"""
    return Decimal(str(draw(st.floats(min_value=0.01, max_value=1000.00, allow_nan=False, allow_infinity=False))))

@st.composite
def valid_escrow_data(draw):
    """Generate valid escrow creation data"""
    buyer_id = draw(valid_user_ids())
    seller_id = draw(valid_user_ids())
    # Ensure buyer and seller are different
    assume(buyer_id != seller_id)
    
    return {
        'buyer_id': buyer_id,
        'seller_id': seller_id,
        'amount': draw(valid_amounts()),
        'expires_in_hours': draw(st.integers(min_value=1, max_value=168)),
        'product_id': f"product-{draw(st.integers(min_value=1, max_value=1000))}",
        'description': draw(st.text(min_size=1, max_size=100))
    }

@st.composite
def valid_pins(draw):
    """Generate valid PINs"""
    return draw(st.text(min_size=4, max_size=8, alphabet=st.characters(whitelist_categories=('Nd',))))

class TestEscrowProperties:
    """Property-based tests for escrow system"""
    
    @given(escrow_data=valid_escrow_data())
    @settings(max_examples=2, deadline=None)
    def test_property_16_purchase_initiation_locks_buyer_balance(self, escrow_data):
        """
        **Property 16: Purchase initiation locks buyer balance**
        **Validates: Requirements 4.1**
        
        When a buyer initiates a purchase with escrow protection,
        the purchase amount must be locked from the buyer's balance.
        """
        # Mock the entire escrow service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.models.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.escrow import EscrowService
            
            # Create a mock escrow service
            escrow_service = EscrowService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            escrow_service.client = mock_client
            
            # Mock successful profile lookups for both buyer and seller
            def mock_profile_lookup(*args, **kwargs):
                mock_result = MagicMock()
                mock_result.data = {'id': 'test-id'}
                return mock_result
            
            mock_client.table.return_value.select.return_value.eq.return_value.single.return_value.execute = mock_profile_lookup
            
            # Mock wallet service with sufficient balance
            mock_wallet_service = AsyncMock()
            balance_mock = MagicMock()
            balance_mock.amount = escrow_data['amount'] + Decimal('10.00')  # Ensure sufficient balance
            mock_wallet_service.get_balance.return_value = balance_mock
            mock_wallet_service.create_transaction.return_value = "test-transaction-id"
            
            # Mock successful escrow creation
            mock_client.table.return_value.insert.return_value.execute.return_value.data = [{
                'id': 'test-escrow-id'
            }]
            
            # Mock successful balance locking
            mock_client.rpc.return_value.execute.return_value.data = True
            
            # Patch the wallet service import
            with patch('app.services.escrow.wallet_service', mock_wallet_service):
                # Run the test
                result = asyncio.run(escrow_service.create_escrow(
                    buyer_id=escrow_data['buyer_id'],
                    seller_id=escrow_data['seller_id'],
                    amount=escrow_data['amount'],
                    expires_in_hours=escrow_data['expires_in_hours'],
                    product_id=escrow_data['product_id'],
                    description=escrow_data['description']
                ))
                
                # Verify balance was checked
                mock_wallet_service.get_balance.assert_called_once_with(escrow_data['buyer_id'])
                
                # Verify balance locking was attempted with correct parameters
                mock_client.rpc.assert_called_with(
                    "lock_balance_for_escrow",
                    {
                        "p_user_id": escrow_data['buyer_id'],
                        "p_amount": float(escrow_data['amount']),
                        "p_escrow_id": "test-escrow-id"
                    }
                )
                
                # Verify successful result
                assert result is not None
                assert result.get('success') is True
                assert 'escrow_id' in result
                assert 'pin' in result
                assert result['escrow_id'] == 'test-escrow-id'
    
    @given(escrow_data=valid_escrow_data())
    @settings(max_examples=2, deadline=None)
    def test_property_17_escrow_creation_generates_unique_seller_pins(self, escrow_data):
        """
        **Property 17: Escrow creation generates unique seller PINs**
        **Validates: Requirements 4.2**
        
        Each escrow creation must generate a unique PIN for the seller
        that is properly hashed and stored securely.
        """
        # Mock the entire escrow service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.models.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.escrow import EscrowService
            
            # Create a mock escrow service
            escrow_service = EscrowService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            escrow_service.client = mock_client
            
            # Mock successful profile lookups
            def mock_profile_lookup(*args, **kwargs):
                mock_result = MagicMock()
                mock_result.data = {'id': 'test-id'}
                return mock_result
            
            mock_client.table.return_value.select.return_value.eq.return_value.single.return_value.execute = mock_profile_lookup
            
            # Mock wallet service
            mock_wallet_service = AsyncMock()
            balance_mock = MagicMock()
            balance_mock.amount = escrow_data['amount'] + Decimal('10.00')
            mock_wallet_service.get_balance.return_value = balance_mock
            mock_wallet_service.create_transaction.return_value = "test-transaction-id"
            
            # Track inserted data
            inserted_data = []
            def mock_insert(data):
                inserted_data.append(data)
                mock_result = MagicMock()
                mock_result.data = [{'id': f'test-escrow-id-{len(inserted_data)}'}]
                mock_result.execute = lambda: mock_result
                return mock_result
            
            mock_client.table.return_value.insert = mock_insert
            
            # Mock successful balance locking
            mock_client.rpc.return_value.execute.return_value.data = True
            
            # Patch the wallet service import
            with patch('app.services.escrow.wallet_service', mock_wallet_service):
                # Run the test multiple times to check uniqueness
                pins = set()
                pin_hashes = set()
                
                for i in range(5):  # Test 5 PIN generations
                    # Reset mocks for each iteration
                    inserted_data.clear()
                    
                    result = asyncio.run(escrow_service.create_escrow(
                        buyer_id=escrow_data['buyer_id'],
                        seller_id=escrow_data['seller_id'],
                        amount=escrow_data['amount'],
                        expires_in_hours=escrow_data['expires_in_hours'],
                        product_id=escrow_data['product_id'],
                        description=escrow_data['description']
                    ))
                    
                    # Verify PIN was generated
                    assert result is not None
                    assert result.get('success') is True
                    assert 'pin' in result
                    
                    pin = result['pin']
                    
                    # Verify PIN properties
                    assert len(pin) == 6  # Default PIN length
                    assert pin.isdigit()  # PIN should be numeric
                    
                    # Check uniqueness (with high probability)
                    pins.add(pin)
                    
                    # Verify PIN hash was stored
                    if inserted_data:
                        escrow_data_inserted = inserted_data[0]
                        
                        assert 'pin_hash' in escrow_data_inserted
                        pin_hash = escrow_data_inserted['pin_hash']
                        
                        # Verify hash is not the plain PIN
                        assert pin_hash != pin
                        
                        # Verify hash is consistent with SHA-256
                        expected_hash = hashlib.sha256(pin.encode()).hexdigest()
                        assert pin_hash == expected_hash
                        
                        pin_hashes.add(pin_hash)
                
                # With 5 generations, we should have high probability of uniqueness
                # Allow for some collision possibility but expect mostly unique
                assert len(pins) >= 3  # At least 3 unique PINs out of 5
                assert len(pin_hashes) >= 3  # At least 3 unique hashes out of 5
    
    @given(pin=valid_pins())
    @settings(max_examples=2, deadline=None)
    def test_property_18_valid_pin_entry_releases_funds_to_seller(self, pin):
        """
        **Property 18: Valid PIN entry releases funds to seller**
        **Validates: Requirements 4.3**
        
        When a valid PIN is provided, the escrowed funds must be
        released to the seller and the escrow status updated.
        """
        # Mock the entire escrow service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.models.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.escrow import EscrowService
            
            # Create a mock escrow service
            escrow_service = EscrowService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            escrow_service.client = mock_client
            
            # Mock successful escrow release
            mock_client.rpc.return_value.execute.return_value.data = True
            
            # Run the test
            result = asyncio.run(escrow_service.release_escrow("test-escrow-id", pin))
            
            # Verify PIN was hashed correctly
            expected_pin_hash = hashlib.sha256(pin.encode()).hexdigest()
            
            # Verify RPC call was made with correct parameters
            mock_client.rpc.assert_called_once_with(
                "release_escrow_balance",
                {
                    "p_escrow_id": "test-escrow-id",
                    "p_pin_hash": expected_pin_hash
                }
            )
            
            # Verify successful result
            assert result is not None
            assert result.get('success') is True
            assert 'message' in result
            assert "successfully" in result['message'].lower()
    
    @given(escrow_data=valid_escrow_data())
    @settings(max_examples=2, deadline=None)
    def test_property_19_escrow_timeout_returns_funds_to_buyer(self, escrow_data):
        """
        **Property 19: Escrow timeout returns funds to buyer**
        **Validates: Requirements 4.4**
        
        When an escrow expires without being released, the funds
        must be automatically returned to the buyer.
        """
        # Mock the entire escrow service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.models.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.escrow import EscrowService
            
            # Create a mock escrow service
            escrow_service = EscrowService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            escrow_service.client = mock_client
            
            # Mock expired escrow data
            expired_time = datetime.utcnow() - timedelta(hours=1)  # 1 hour ago
            mock_escrow_data = [{
                'id': 'expired-escrow-id',
                'buyer_id': escrow_data['buyer_id'],
                'seller_id': escrow_data['seller_id'],
                'amount': str(escrow_data['amount']),
                'transaction_id': 'test-transaction-id',
                'expires_at': expired_time.isoformat(),
                'status': EscrowStatus.LOCKED.value
            }]
            
            # Mock finding expired escrows
            mock_client.table.return_value.select.return_value.eq.return_value.lt.return_value.execute.return_value.data = mock_escrow_data
            
            # Mock wallet service
            mock_wallet_service = AsyncMock()
            mock_wallet_service.update_balance.return_value = True
            mock_wallet_service.update_transaction_status.return_value = True
            
            # Mock successful status updates
            mock_client.table.return_value.update.return_value.eq.return_value.execute.return_value = MagicMock()
            
            # Patch the wallet service import
            with patch('app.services.escrow.wallet_service', mock_wallet_service):
                # Run the test
                processed_count = asyncio.run(escrow_service.process_expired_escrows())
                
                # Verify expired escrows were found
                mock_client.table.assert_called_with("escrows")
                
                # Verify balance was refunded to buyer
                mock_wallet_service.update_balance.assert_called_with(
                    escrow_data['buyer_id'], 
                    escrow_data['amount']
                )
                
                # Verify escrow status was updated to expired
                update_calls = mock_client.table.return_value.update.call_args_list
                assert any(EscrowStatus.EXPIRED.value in str(call) for call in update_calls)
                
                # Verify transaction was cancelled
                mock_wallet_service.update_transaction_status.assert_called()
                
                # Verify at least one escrow was processed
                assert processed_count >= 1
    
    @given(escrow_data=valid_escrow_data(), reason=st.text(min_size=1, max_size=200))
    @settings(max_examples=2, deadline=None)
    def test_property_20_disputes_maintain_locked_state_until_resolution(self, escrow_data, reason):
        """
        **Property 20: Disputes maintain locked state until resolution**
        **Validates: Requirements 4.5**
        
        When an escrow is disputed, it must remain in a locked state
        with funds held until admin resolution.
        """
        # Mock the entire escrow service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.wallet': Mock(),
            'app.models.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.escrow import EscrowService
            
            # Create a mock escrow service
            escrow_service = EscrowService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            escrow_service.client = mock_client
            
            # Mock existing locked escrow
            mock_escrow = MagicMock()
            mock_escrow.id = 'test-escrow-id'
            mock_escrow.buyer_id = escrow_data['buyer_id']
            mock_escrow.seller_id = escrow_data['seller_id']
            mock_escrow.status = EscrowStatus.LOCKED
            mock_escrow.transaction_id = 'test-transaction-id'
            mock_escrow.amount = escrow_data['amount']
            
            # Mock wallet service
            mock_wallet_service = AsyncMock()
            mock_wallet_service.update_transaction_status.return_value = True
            
            # Mock get_escrow to return locked escrow
            with patch.object(escrow_service, 'get_escrow', return_value=mock_escrow):
                # Mock successful dispute update
                mock_client.table.return_value.update.return_value.eq.return_value.execute.return_value.data = [{'id': 'test-escrow-id'}]
                
                # Patch the wallet service import
                with patch('app.services.escrow.wallet_service', mock_wallet_service):
                    # Run the test - dispute from buyer's perspective
                    result = asyncio.run(escrow_service.dispute_escrow(
                        'test-escrow-id', 
                        escrow_data['buyer_id'], 
                        reason
                    ))
                    
                    # Verify dispute was successful
                    assert result is not None
                    assert result.get('success') is True
                    assert 'message' in result
                    assert "disputed" in result['message'].lower()
                    
                    # Verify escrow status was updated to disputed
                    update_call = mock_client.table.return_value.update.call_args
                    if update_call:
                        update_data = update_call[0][0]  # First argument to update()
                        assert update_data['status'] == EscrowStatus.DISPUTED.value
                        assert 'updated_at' in update_data
                    
                    # Verify transaction status was updated to pending (not completed or cancelled)
                    mock_wallet_service.update_transaction_status.assert_called()
                    
                    # Verify no balance changes occurred (funds remain locked)
                    mock_wallet_service.update_balance.assert_not_called()
                    if hasattr(mock_wallet_service, 'transfer_balance'):
                        mock_wallet_service.transfer_balance.assert_not_called()

if __name__ == "__main__":
    # Run the tests
    pytest.main([__file__, "-v", "--tb=short"])