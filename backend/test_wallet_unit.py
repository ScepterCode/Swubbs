"""
Unit tests for wallet operations and balance management.

Tests core wallet functionality including:
- Balance management and atomic updates
- Transfer operations and validation
- Transaction history and status tracking
- Error handling and edge cases

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5**
"""

import pytest
import asyncio
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
import sys
import os

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from services.wallet import WalletService
from models.wallet import TransferRequest, BalanceUpdate
from core.exceptions import InsufficientBalanceError, UserNotFoundError


class TestWalletService:
    """Unit tests for WalletService"""
    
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
    def wallet_service(self, mock_supabase):
        """Create WalletService instance with mocked dependencies"""
        with patch('services.wallet.get_supabase_client', return_value=mock_supabase):
            return WalletService()
    
    def test_get_balance_existing_user(self, wallet_service, mock_supabase):
        """Test getting balance for existing user"""
        # Arrange
        user_id = "user-123"
        expected_balance = Decimal("100.50")
        mock_supabase.execute.return_value.data = [{"amount": expected_balance}]
        
        # Act
        result = asyncio.run(wallet_service.get_balance(user_id))
        
        # Assert
        assert result == expected_balance
        mock_supabase.table.assert_called_with("balances")
        mock_supabase.select.assert_called_with("amount")
        mock_supabase.eq.assert_called_with("user_id", user_id)
    
    def test_get_balance_new_user(self, wallet_service, mock_supabase):
        """Test getting balance for new user returns zero"""
        # Arrange
        user_id = "user-new"
        mock_supabase.execute.return_value.data = []
        
        # Act
        result = asyncio.run(wallet_service.get_balance(user_id))
        
        # Assert
        assert result == Decimal("0.00")
    
    def test_update_balance_atomic_operation(self, wallet_service, mock_supabase):
        """Test balance update uses atomic database operation"""
        # Arrange
        user_id = "user-123"
        amount = Decimal("50.00")
        mock_supabase.execute.return_value.data = [{"amount": Decimal("150.00")}]
        
        # Act
        result = asyncio.run(wallet_service.update_balance(user_id, amount))
        
        # Assert
        assert result == Decimal("150.00")
        mock_supabase.rpc.assert_called_with("update_balance_atomic", {
            "p_user_id": user_id,
            "p_amount": float(amount)
        })
    
    def test_transfer_sufficient_balance(self, wallet_service, mock_supabase):
        """Test successful transfer with sufficient balance"""
        # Arrange
        transfer_request = TransferRequest(
            to_phone="+2348012345678",
            amount=Decimal("25.00"),
            description="Test transfer"
        )
        from_user_id = "user-sender"
        
        # Mock balance check
        mock_supabase.execute.return_value.data = [{"amount": Decimal("100.00")}]
        
        # Mock user lookup
        with patch.object(wallet_service, '_get_user_by_phone') as mock_lookup:
            mock_lookup.return_value = {"id": "user-receiver"}
            
            # Mock transfer execution
            mock_supabase.rpc.return_value.execute.return_value.data = [{
                "id": "txn-123",
                "status": "completed"
            }]
            
            # Act
            result = asyncio.run(wallet_service.transfer(from_user_id, transfer_request))
            
            # Assert
            assert result["status"] == "completed"
            mock_supabase.rpc.assert_called_with("execute_transfer", {
                "p_from_user_id": from_user_id,
                "p_to_user_id": "user-receiver",
                "p_amount": float(transfer_request.amount),
                "p_description": transfer_request.description
            })
    
    def test_transfer_insufficient_balance(self, wallet_service, mock_supabase):
        """Test transfer fails with insufficient balance"""
        # Arrange
        transfer_request = TransferRequest(
            to_phone="+2348012345678",
            amount=Decimal("150.00")
        )
        from_user_id = "user-sender"
        
        # Mock insufficient balance
        mock_supabase.execute.return_value.data = [{"amount": Decimal("50.00")}]
        
        # Act & Assert
        with pytest.raises(InsufficientBalanceError):
            asyncio.run(wallet_service.transfer(from_user_id, transfer_request))
    
    def test_transfer_user_not_found(self, wallet_service, mock_supabase):
        """Test transfer fails when recipient not found"""
        # Arrange
        transfer_request = TransferRequest(
            to_phone="+2348012345678",
            amount=Decimal("25.00")
        )
        from_user_id = "user-sender"
        
        # Mock sufficient balance
        mock_supabase.execute.return_value.data = [{"amount": Decimal("100.00")}]
        
        # Mock user not found
        with patch.object(wallet_service, '_get_user_by_phone') as mock_lookup:
            mock_lookup.return_value = None
            
            # Act & Assert
            with pytest.raises(UserNotFoundError):
                asyncio.run(wallet_service.transfer(from_user_id, transfer_request))
    
    def test_get_transaction_history_pagination(self, wallet_service, mock_supabase):
        """Test transaction history with pagination"""
        # Arrange
        user_id = "user-123"
        page = 1
        limit = 10
        
        mock_transactions = [
            {
                "id": "txn-1",
                "type": "transfer",
                "amount": Decimal("25.00"),
                "status": "completed",
                "created_at": "2024-01-01T00:00:00Z"
            },
            {
                "id": "txn-2", 
                "type": "purchase",
                "amount": Decimal("50.00"),
                "status": "completed",
                "created_at": "2024-01-02T00:00:00Z"
            }
        ]
        mock_supabase.execute.return_value.data = mock_transactions
        
        # Act
        result = asyncio.run(wallet_service.get_transaction_history(user_id, page, limit))
        
        # Assert
        assert len(result) == 2
        assert result[0]["id"] == "txn-1"
        mock_supabase.range.assert_called_with(0, 9)  # page 1, limit 10
    
    def test_balance_precision_maintained(self, wallet_service, mock_supabase):
        """Test balance maintains 2 decimal place precision"""
        # Arrange
        user_id = "user-123"
        amount = Decimal("33.333")  # More than 2 decimal places
        
        # Mock response with precise amount
        mock_supabase.execute.return_value.data = [{"amount": Decimal("133.33")}]
        
        # Act
        result = asyncio.run(wallet_service.update_balance(user_id, amount))
        
        # Assert
        assert result.as_tuple().exponent == -2  # 2 decimal places
        assert str(result) == "133.33"
    
    def test_concurrent_balance_updates(self, wallet_service, mock_supabase):
        """Test concurrent balance updates are handled atomically"""
        # Arrange
        user_id = "user-123"
        amount1 = Decimal("10.00")
        amount2 = Decimal("20.00")
        
        # Mock atomic operation responses
        mock_supabase.execute.return_value.data = [{"amount": Decimal("130.00")}]
        
        # Act - simulate concurrent updates
        tasks = [
            wallet_service.update_balance(user_id, amount1),
            wallet_service.update_balance(user_id, amount2)
        ]
        results = asyncio.run(asyncio.gather(*tasks))
        
        # Assert
        assert all(isinstance(result, Decimal) for result in results)
        assert mock_supabase.rpc.call_count == 2  # Both operations called