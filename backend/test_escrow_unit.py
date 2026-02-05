"""
Unit tests for escrow creation, PIN handling, and release logic.

Tests core escrow functionality including:
- Escrow creation and fund locking
- PIN generation and secure hashing
- Fund release with PIN verification
- Timeout handling and automatic returns
- Dispute management

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**
"""

import pytest
import asyncio
from decimal import Decimal
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
import sys
import os
import hashlib

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from services.escrow import EscrowService
from models.escrow import EscrowCreate, EscrowRelease
from core.exceptions import InsufficientBalanceError, InvalidPinError, EscrowNotFoundError


class TestEscrowService:
    """Unit tests for EscrowService"""
    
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
    def escrow_service(self, mock_supabase):
        """Create EscrowService instance with mocked dependencies"""
        with patch('services.escrow.get_supabase_client', return_value=mock_supabase):
            return EscrowService()
    
    def test_create_escrow_sufficient_balance(self, escrow_service, mock_supabase):
        """Test escrow creation with sufficient buyer balance"""
        # Arrange
        escrow_request = EscrowCreate(
            buyer_id="buyer-123",
            seller_id="seller-456",
            amount=Decimal("100.00"),
            product_id="product-789",
            expires_in_hours=72
        )
        
        # Mock buyer balance check
        mock_supabase.execute.return_value.data = [{"amount": Decimal("200.00")}]
        
        # Mock escrow creation
        escrow_id = "escrow-123"
        pin = "1234"
        mock_supabase.rpc.return_value.execute.return_value.data = [{
            "id": escrow_id,
            "pin": pin,
            "status": "locked"
        }]
        
        # Act
        result = asyncio.run(escrow_service.create_escrow(escrow_request))
        
        # Assert
        assert result["id"] == escrow_id
        assert result["pin"] == pin
        assert result["status"] == "locked"
        mock_supabase.rpc.assert_called_with("create_escrow_transaction", {
            "p_buyer_id": escrow_request.buyer_id,
            "p_seller_id": escrow_request.seller_id,
            "p_amount": float(escrow_request.amount),
            "p_product_id": escrow_request.product_id,
            "p_expires_in_hours": escrow_request.expires_in_hours
        })
    
    def test_create_escrow_insufficient_balance(self, escrow_service, mock_supabase):
        """Test escrow creation fails with insufficient balance"""
        # Arrange
        escrow_request = EscrowCreate(
            buyer_id="buyer-123",
            seller_id="seller-456",
            amount=Decimal("300.00"),
            product_id="product-789"
        )
        
        # Mock insufficient balance
        mock_supabase.execute.return_value.data = [{"amount": Decimal("200.00")}]
        
        # Act & Assert
        with pytest.raises(InsufficientBalanceError):
            asyncio.run(escrow_service.create_escrow(escrow_request))
    
    def test_generate_pin_unique_and_secure(self, escrow_service):
        """Test PIN generation creates unique secure PINs"""
        # Act
        pin1 = escrow_service._generate_pin()
        pin2 = escrow_service._generate_pin()
        
        # Assert
        assert len(pin1) == 6  # 6-digit PIN
        assert len(pin2) == 6
        assert pin1 != pin2  # Should be unique
        assert pin1.isdigit()  # Should be numeric
        assert pin2.isdigit()
    
    def test_hash_pin_secure_algorithm(self, escrow_service):
        """Test PIN hashing uses secure algorithm"""
        # Arrange
        pin = "123456"
        
        # Act
        hashed_pin = escrow_service._hash_pin(pin)
        
        # Assert
        assert hashed_pin != pin  # Should be hashed
        assert len(hashed_pin) > 20  # Should be substantial length
        
        # Test same PIN produces same hash
        hashed_pin2 = escrow_service._hash_pin(pin)
        assert hashed_pin == hashed_pin2
    
    def test_verify_pin_correct(self, escrow_service):
        """Test PIN verification with correct PIN"""
        # Arrange
        pin = "123456"
        hashed_pin = escrow_service._hash_pin(pin)
        
        # Act
        result = escrow_service._verify_pin(pin, hashed_pin)
        
        # Assert
        assert result is True
    
    def test_verify_pin_incorrect(self, escrow_service):
        """Test PIN verification with incorrect PIN"""
        # Arrange
        correct_pin = "123456"
        incorrect_pin = "654321"
        hashed_pin = escrow_service._hash_pin(correct_pin)
        
        # Act
        result = escrow_service._verify_pin(incorrect_pin, hashed_pin)
        
        # Assert
        assert result is False
    
    def test_release_escrow_valid_pin(self, escrow_service, mock_supabase):
        """Test escrow release with valid PIN"""
        # Arrange
        release_request = EscrowRelease(
            escrow_id="escrow-123",
            pin="123456"
        )
        
        # Mock escrow lookup
        hashed_pin = escrow_service._hash_pin("123456")
        mock_supabase.execute.return_value.data = [{
            "id": "escrow-123",
            "pin_hash": hashed_pin,
            "status": "locked",
            "amount": Decimal("100.00"),
            "seller_id": "seller-456"
        }]
        
        # Mock release execution
        mock_supabase.rpc.return_value.execute.return_value.data = [{
            "id": "escrow-123",
            "status": "released"
        }]
        
        # Act
        result = asyncio.run(escrow_service.release_escrow(release_request))
        
        # Assert
        assert result["status"] == "released"
        mock_supabase.rpc.assert_called_with("release_escrow_funds", {
            "p_escrow_id": release_request.escrow_id
        })
    
    def test_release_escrow_invalid_pin(self, escrow_service, mock_supabase):
        """Test escrow release fails with invalid PIN"""
        # Arrange
        release_request = EscrowRelease(
            escrow_id="escrow-123",
            pin="wrong-pin"
        )
        
        # Mock escrow lookup
        correct_hashed_pin = escrow_service._hash_pin("123456")
        mock_supabase.execute.return_value.data = [{
            "id": "escrow-123",
            "pin_hash": correct_hashed_pin,
            "status": "locked"
        }]
        
        # Act & Assert
        with pytest.raises(InvalidPinError):
            asyncio.run(escrow_service.release_escrow(release_request))
    
    def test_release_escrow_not_found(self, escrow_service, mock_supabase):
        """Test escrow release fails when escrow not found"""
        # Arrange
        release_request = EscrowRelease(
            escrow_id="nonexistent-escrow",
            pin="123456"
        )
        
        # Mock escrow not found
        mock_supabase.execute.return_value.data = []
        
        # Act & Assert
        with pytest.raises(EscrowNotFoundError):
            asyncio.run(escrow_service.release_escrow(release_request))
    
    def test_check_expired_escrows(self, escrow_service, mock_supabase):
        """Test automatic return of expired escrows"""
        # Arrange
        expired_time = datetime.utcnow() - timedelta(hours=1)
        
        # Mock expired escrows
        mock_supabase.execute.return_value.data = [
            {
                "id": "escrow-expired-1",
                "buyer_id": "buyer-123",
                "amount": Decimal("50.00"),
                "expires_at": expired_time.isoformat()
            },
            {
                "id": "escrow-expired-2", 
                "buyer_id": "buyer-456",
                "amount": Decimal("75.00"),
                "expires_at": expired_time.isoformat()
            }
        ]
        
        # Mock return execution
        mock_supabase.rpc.return_value.execute.return_value.data = [
            {"id": "escrow-expired-1", "status": "expired"},
            {"id": "escrow-expired-2", "status": "expired"}
        ]
        
        # Act
        result = asyncio.run(escrow_service.process_expired_escrows())
        
        # Assert
        assert len(result) == 2
        assert all(escrow["status"] == "expired" for escrow in result)
        mock_supabase.rpc.assert_called_with("return_expired_escrows")
    
    def test_get_escrow_status(self, escrow_service, mock_supabase):
        """Test getting escrow status"""
        # Arrange
        escrow_id = "escrow-123"
        
        # Mock escrow data
        mock_supabase.execute.return_value.data = [{
            "id": escrow_id,
            "status": "locked",
            "amount": Decimal("100.00"),
            "expires_at": "2024-01-01T12:00:00Z",
            "created_at": "2024-01-01T00:00:00Z"
        }]
        
        # Act
        result = asyncio.run(escrow_service.get_escrow_status(escrow_id))
        
        # Assert
        assert result["id"] == escrow_id
        assert result["status"] == "locked"
        assert result["amount"] == Decimal("100.00")
    
    def test_dispute_escrow(self, escrow_service, mock_supabase):
        """Test marking escrow as disputed"""
        # Arrange
        escrow_id = "escrow-123"
        dispute_reason = "Item not as described"
        
        # Mock dispute update
        mock_supabase.execute.return_value.data = [{
            "id": escrow_id,
            "status": "disputed"
        }]
        
        # Act
        result = asyncio.run(escrow_service.dispute_escrow(escrow_id, dispute_reason))
        
        # Assert
        assert result["status"] == "disputed"
        mock_supabase.update.assert_called_with({
            "status": "disputed",
            "dispute_reason": dispute_reason,
            "disputed_at": pytest.approx(datetime.utcnow(), abs=timedelta(seconds=5))
        })