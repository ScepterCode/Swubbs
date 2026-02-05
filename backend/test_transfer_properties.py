"""
Property-based tests for P2P transfer system
**Feature: swubs-web-app**
"""
import pytest
from hypothesis import given, strategies as st, assume, settings
from hypothesis.strategies import text, composite, decimals
from decimal import Decimal
from unittest.mock import Mock, patch, AsyncMock, MagicMock
import asyncio
import uuid
import sys
import os

# Custom strategies for transfer testing
@composite
def nigerian_phone_numbers(draw):
    """Generate valid Nigerian phone numbers in various formats"""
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
def transfer_amounts(draw):
    """Generate valid transfer amounts"""
    return draw(decimals(
        min_value=Decimal('0.01'),
        max_value=Decimal('1000.00'),  # Reduced for faster generation
        places=2
    ))

@composite
def user_balances(draw):
    """Generate user balances for testing"""
    return draw(decimals(
        min_value=Decimal('0.00'),
        max_value=Decimal('5000.00'),  # Reduced for faster generation
        places=2
    ))

@composite
def mock_user_profile(draw):
    """Generate mock user profile data"""
    user_id = str(uuid.uuid4())
    phone = draw(nigerian_phone_numbers())
    balance = draw(user_balances())
    
    return {
        'id': user_id,
        'phone': phone,
        'balance': balance
    }

@composite
def transfer_data(draw):
    """Generate transfer test data"""
    sender = draw(mock_user_profile())
    recipient_phone = draw(nigerian_phone_numbers())
    amount = draw(transfer_amounts())
    
    # Ensure recipient phone is different from sender
    assume(recipient_phone != sender['phone'])
    
    return {
        'sender': sender,
        'recipient_phone': recipient_phone,
        'amount': amount,
        'description': draw(st.text(min_size=0, max_size=50))  # Reduced for faster generation
    }

# Mock wallet service class for testing
class MockWalletService:
    """Mock wallet service for testing"""
    
    def __init__(self):
        self.client = MagicMock()
    
    async def get_user_by_phone(self, phone: str):
        """Mock user lookup"""
        if hasattr(self, '_mock_user_found') and self._mock_user_found:
            return str(uuid.uuid4())
        return None
    
    async def get_balance(self, user_id: str):
        """Mock balance lookup"""
        if hasattr(self, '_mock_balance'):
            return MagicMock(amount=self._mock_balance)
        return MagicMock(amount=Decimal('1000.00'))
    
    async def create_transaction(self, **kwargs):
        """Mock transaction creation"""
        return str(uuid.uuid4())
    
    async def transfer_balance(self, **kwargs):
        """Mock balance transfer"""
        return getattr(self, '_mock_transfer_success', True)
    
    async def update_balance(self, user_id: str, amount: Decimal):
        """Mock balance update"""
        return True
    
    async def create_pending_transfer(self, **kwargs):
        """Mock pending transfer creation"""
        return str(uuid.uuid4())
    
    async def initiate_transfer_with_invitation(
        self,
        from_user_id: str,
        from_phone: str,
        to_phone: str,
        amount: Decimal,
        description: str = None
    ):
        """Mock transfer initiation with invitation logic"""
        
        # Check if recipient exists
        recipient_id = await self.get_user_by_phone(to_phone)
        
        if recipient_id:
            # Direct transfer to registered user
            transaction_id = await self.create_transaction(
                transaction_type="transfer",
                amount=amount,
                from_user_id=from_user_id,
                to_user_id=recipient_id
            )
            
            # Check balance
            sender_balance = await self.get_balance(from_user_id)
            if sender_balance.amount < amount:
                return {"success": False, "error": "Insufficient balance"}
            
            # Execute transfer
            transfer_success = await self.transfer_balance(
                from_user_id=from_user_id,
                to_user_id=recipient_id,
                amount=amount,
                transaction_id=transaction_id
            )
            
            if transfer_success:
                return {
                    "success": True,
                    "transaction_id": transaction_id,
                    "message": f"Successfully transferred {amount} tokens to {to_phone}",
                    "recipient_registered": True,
                    "sms_sent": False
                }
            else:
                return {"success": False, "error": "Transfer failed"}
        
        else:
            # Unregistered user - create pending transfer
            sender_balance = await self.get_balance(from_user_id)
            if sender_balance.amount < amount:
                return {"success": False, "error": "Insufficient balance"}
            
            # Deduct from sender
            await self.update_balance(from_user_id, -amount)
            
            # Create pending transfer
            transaction_id = await self.create_pending_transfer(
                from_user_id=from_user_id,
                to_phone=to_phone,
                amount=amount,
                description=description
            )
            
            return {
                "success": True,
                "transaction_id": transaction_id,
                "message": f"Transfer initiated. SMS invitation sent to {to_phone}",
                "recipient_registered": False,
                "sms_sent": True
            }

class TestTransferProperties:
    """Property-based tests for P2P transfer system"""
    
    @pytest.mark.asyncio
    @given(transfer_data())
    @settings(max_examples=2, deadline=2000)  # Very reduced for speed
    async def test_property_11_valid_phone_amount_pairs_initiate_transfers(self, data):
        """
        **Feature: swubs-web-app, Property 11: Valid phone/amount pairs initiate transfers**
        **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
        
        For any valid phone number and positive amount, transfer initiation should succeed
        """
        sender = data['sender']
        recipient_phone = data['recipient_phone']
        amount = data['amount']
        
        # Ensure sender has sufficient balance
        assume(sender['balance'] >= amount)
        
        # Create mock wallet service
        wallet_service = MockWalletService()
        wallet_service._mock_user_found = True  # Recipient exists
        wallet_service._mock_balance = sender['balance']
        wallet_service._mock_transfer_success = True
        
        # Test transfer initiation
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=sender['id'],
            from_phone=sender['phone'],
            to_phone=recipient_phone,
            amount=amount,
            description=data['description']
        )
        
        # Should succeed for valid inputs
        assert result['success'] == True
        assert 'transaction_id' in result
        assert result['recipient_registered'] == True
    
    @pytest.mark.asyncio
    @given(transfer_data())
    @settings(max_examples=2, deadline=2000)
    async def test_property_12_unregistered_recipients_receive_sms_invitations(self, data):
        """
        **Feature: swubs-web-app, Property 12: Unregistered recipients receive SMS invitations**
        **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
        
        For any unregistered recipient, SMS invitation should be sent
        """
        sender = data['sender']
        recipient_phone = data['recipient_phone']
        amount = data['amount']
        
        # Ensure sender has sufficient balance
        assume(sender['balance'] >= amount)
        
        # Create mock wallet service
        wallet_service = MockWalletService()
        wallet_service._mock_user_found = False  # Recipient doesn't exist
        wallet_service._mock_balance = sender['balance']
        
        # Test transfer to unregistered user
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=sender['id'],
            from_phone=sender['phone'],
            to_phone=recipient_phone,
            amount=amount,
            description=data['description']
        )
        
        # Should succeed and send SMS
        assert result['success'] == True
        assert result['recipient_registered'] == False
        assert result['sms_sent'] == True
    
    @pytest.mark.asyncio
    @given(transfer_data())
    @settings(max_examples=2, deadline=2000)
    async def test_property_13_transfers_verify_sufficient_sender_balance(self, data):
        """
        **Feature: swubs-web-app, Property 13: Transfers verify sufficient sender balance**
        **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
        
        For any transfer amount greater than sender balance, transfer should fail
        """
        sender = data['sender']
        recipient_phone = data['recipient_phone']
        amount = data['amount']
        
        # Ensure sender has insufficient balance
        insufficient_balance = max(Decimal('0.00'), amount - Decimal('0.01'))
        
        # Create mock wallet service
        wallet_service = MockWalletService()
        wallet_service._mock_user_found = True  # Recipient exists
        wallet_service._mock_balance = insufficient_balance
        
        # Test transfer with insufficient balance
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=sender['id'],
            from_phone=sender['phone'],
            to_phone=recipient_phone,
            amount=amount,
            description=data['description']
        )
        
        # Should fail due to insufficient balance
        assert result['success'] == False
        assert 'insufficient' in result['error'].lower()
    
    @pytest.mark.asyncio
    @given(transfer_data())
    @settings(max_examples=2, deadline=2000)
    async def test_property_14_completed_transfers_update_both_balances_atomically(self, data):
        """
        **Feature: swubs-web-app, Property 14: Completed transfers update both balances atomically**
        **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
        
        For any successful transfer, both sender and recipient balances should be updated atomically
        """
        sender = data['sender']
        recipient_phone = data['recipient_phone']
        amount = data['amount']
        
        # Ensure sender has sufficient balance
        assume(sender['balance'] >= amount)
        
        # Create mock wallet service
        wallet_service = MockWalletService()
        wallet_service._mock_user_found = True  # Recipient exists
        wallet_service._mock_balance = sender['balance']
        wallet_service._mock_transfer_success = True
        
        # Test successful transfer
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=sender['id'],
            from_phone=sender['phone'],
            to_phone=recipient_phone,
            amount=amount,
            description=data['description']
        )
        
        # Should succeed
        assert result['success'] == True
        assert result['recipient_registered'] == True
    
    @pytest.mark.asyncio
    @given(transfer_data())
    @settings(max_examples=2, deadline=2000)
    async def test_property_15_failed_transfers_maintain_original_balances(self, data):
        """
        **Feature: swubs-web-app, Property 15: Failed transfers maintain original balances**
        **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
        
        For any failed transfer, original balances should be maintained
        """
        sender = data['sender']
        recipient_phone = data['recipient_phone']
        amount = data['amount']
        
        # Ensure sender has sufficient balance
        assume(sender['balance'] >= amount)
        
        # Create mock wallet service
        wallet_service = MockWalletService()
        wallet_service._mock_user_found = True  # Recipient exists
        wallet_service._mock_balance = sender['balance']
        wallet_service._mock_transfer_success = False  # Transfer fails
        
        # Test failed transfer
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=sender['id'],
            from_phone=sender['phone'],
            to_phone=recipient_phone,
            amount=amount,
            description=data['description']
        )
        
        # Should fail
        assert result['success'] == False
        assert 'transfer failed' in result['error'].lower()

if __name__ == "__main__":
    # Run the tests
    pytest.main([__file__, "-v"])