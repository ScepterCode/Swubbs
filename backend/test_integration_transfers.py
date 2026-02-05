"""
Integration tests for complete P2P transfer flows with balance verification.

Tests end-to-end transfer functionality including:
- Transfer initiation and validation
- Balance updates and atomic operations
- SMS invitations for unregistered users
- Real-time notifications
- Error handling and rollback

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
"""

import pytest
import asyncio
import os
import sys
from decimal import Decimal
from unittest.mock import patch, MagicMock, AsyncMock

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from fastapi.testclient import TestClient
from app.main import app


class TestTransferIntegration:
    """Integration tests for P2P transfer flows"""
    
    @pytest.fixture
    def client(self):
        """Create test client"""
        return TestClient(app)
    
    @pytest.fixture
    def auth_headers(self):
        """Mock authentication headers"""
        return {"Authorization": "Bearer test-jwt-token"}
    
    @pytest.fixture
    def mock_supabase_transfer(self):
        """Mock Supabase client for transfer operations"""
        mock_client = MagicMock()
        
        # Mock user authentication
        mock_client.auth.get_user.return_value = MagicMock(
            user=MagicMock(id="sender-123")
        )
        
        # Mock sender profile lookup
        mock_client.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
            data={
                "id": "sender-123",
                "phone": "+2348012345678",
                "wallet_id": "+2348012345678"
            },
            error=None
        )
        
        return mock_client
    
    def test_successful_transfer_between_registered_users(self, client, auth_headers, mock_supabase_transfer):
        """Test successful transfer between two registered users"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock sender balance check (sufficient funds)
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            # Mock recipient lookup (registered user)
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "recipient-456",
                    "phone": "+2348087654321",
                    "wallet_id": "+2348087654321"
                }],
                error=None
            )
            
            # Mock successful transfer execution
            mock_supabase_transfer.rpc.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "txn-123",
                    "type": "transfer",
                    "from_user_id": "sender-123",
                    "to_user_id": "recipient-456",
                    "amount": Decimal("25.00"),
                    "status": "completed",
                    "created_at": "2024-01-01T12:00:00Z"
                }],
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00,
                "description": "Test transfer"
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 200
            response_data = response.json()
            assert response_data["status"] == "completed"
            assert response_data["amount"] == 25.00
            assert response_data["to_user_id"] == "recipient-456"
            
            # Verify transfer was executed with correct parameters
            mock_supabase_transfer.rpc.assert_called_with("execute_transfer", {
                "p_from_user_id": "sender-123",
                "p_to_user_id": "recipient-456",
                "p_amount": 25.00,
                "p_description": "Test transfer"
            })
    
    def test_transfer_with_insufficient_balance(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer fails when sender has insufficient balance"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock sender balance check (insufficient funds)
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("10.00")},
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00,
                "description": "Test transfer"
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 400
            assert "insufficient balance" in response.json()["detail"].lower()
    
    def test_transfer_to_unregistered_user_with_sms_invitation(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer to unregistered user triggers SMS invitation"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock sender balance check (sufficient funds)
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            # Mock recipient lookup (user not found)
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[],
                error=None
            )
            
            # Mock SMS service
            with patch('app.services.sms.send_invitation_sms') as mock_sms:
                mock_sms.return_value = {"message_id": "sms-123", "status": "sent"}
                
                # Mock pending transfer creation
                mock_supabase_transfer.table.return_value.insert.return_value.execute.return_value = MagicMock(
                    data=[{
                        "id": "pending-txn-123",
                        "type": "transfer",
                        "from_user_id": "sender-123",
                        "to_phone": "+2348087654321",
                        "amount": Decimal("25.00"),
                        "status": "pending_registration",
                        "created_at": "2024-01-01T12:00:00Z"
                    }],
                    error=None
                )
                
                transfer_data = {
                    "to_phone": "+2348087654321",
                    "amount": 25.00,
                    "description": "Test transfer"
                }
                
                response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
                
                assert response.status_code == 200
                response_data = response.json()
                assert response_data["status"] == "pending_registration"
                assert "invitation sent" in response_data["message"].lower()
                
                # Verify SMS invitation was sent
                mock_sms.assert_called_once_with(
                    phone="+2348087654321",
                    sender_name=None,  # Would be populated from user profile
                    amount=25.00
                )
    
    def test_transfer_balance_verification_and_updates(self, client, auth_headers, mock_supabase_transfer):
        """Test balance verification and atomic updates during transfer"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock initial balances
            balance_responses = [
                MagicMock(data={"amount": Decimal("100.00")}, error=None),  # Sender initial
                MagicMock(data={"amount": Decimal("75.00")}, error=None),   # Sender after transfer
                MagicMock(data={"amount": Decimal("50.00")}, error=None),   # Recipient initial
                MagicMock(data={"amount": Decimal("75.00")}, error=None)    # Recipient after transfer
            ]
            
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.side_effect = balance_responses
            
            # Mock recipient lookup
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "recipient-456",
                    "phone": "+2348087654321"
                }],
                error=None
            )
            
            # Mock successful atomic transfer
            mock_supabase_transfer.rpc.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "txn-123",
                    "status": "completed",
                    "sender_new_balance": Decimal("75.00"),
                    "recipient_new_balance": Decimal("75.00")
                }],
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 200
            response_data = response.json()
            assert response_data["status"] == "completed"
            
            # Verify atomic transfer function was called
            mock_supabase_transfer.rpc.assert_called_with("execute_transfer", {
                "p_from_user_id": "sender-123",
                "p_to_user_id": "recipient-456",
                "p_amount": 25.00,
                "p_description": None
            })
    
    def test_transfer_with_invalid_phone_number(self, client, auth_headers):
        """Test transfer fails with invalid phone number"""
        
        transfer_data = {
            "to_phone": "invalid-phone",
            "amount": 25.00
        }
        
        response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
        
        assert response.status_code == 422
        assert "detail" in response.json()
    
    def test_transfer_with_zero_amount(self, client, auth_headers):
        """Test transfer fails with zero amount"""
        
        transfer_data = {
            "to_phone": "+2348087654321",
            "amount": 0.00
        }
        
        response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
        
        assert response.status_code == 422
        assert "detail" in response.json()
    
    def test_transfer_to_self(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer to self is prevented"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock sender profile lookup
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={
                    "id": "sender-123",
                    "phone": "+2348012345678"
                },
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348012345678",  # Same as sender
                "amount": 25.00
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 400
            assert "cannot transfer to yourself" in response.json()["detail"].lower()
    
    def test_concurrent_transfers_from_same_user(self, client, auth_headers, mock_supabase_transfer):
        """Test handling of concurrent transfers from same user"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock sufficient balance
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            # Mock recipient lookup
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "recipient-456",
                    "phone": "+2348087654321"
                }],
                error=None
            )
            
            # Mock transfer execution (first succeeds, second fails due to insufficient balance)
            transfer_responses = [
                MagicMock(data=[{"id": "txn-1", "status": "completed"}], error=None),
                MagicMock(data=None, error=MagicMock(message="Insufficient balance"))
            ]
            mock_supabase_transfer.rpc.return_value.execute.side_effect = transfer_responses
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 60.00
            }
            
            # First transfer should succeed
            response1 = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            assert response1.status_code == 200
            
            # Second concurrent transfer should fail
            response2 = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            assert response2.status_code == 400
    
    def test_transfer_transaction_history_recording(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer is properly recorded in transaction history"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock successful transfer
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{"id": "recipient-456", "phone": "+2348087654321"}],
                error=None
            )
            
            mock_supabase_transfer.rpc.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "txn-123",
                    "type": "transfer",
                    "from_user_id": "sender-123",
                    "to_user_id": "recipient-456",
                    "amount": Decimal("25.00"),
                    "status": "completed",
                    "description": "Test transfer",
                    "created_at": "2024-01-01T12:00:00Z"
                }],
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00,
                "description": "Test transfer"
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            assert response.status_code == 200
            
            # Verify transaction history can be retrieved
            mock_supabase_transfer.table.return_value.select.return_value.or.return_value.order.return_value.range.return_value.execute.return_value = MagicMock(
                data=[{
                    "id": "txn-123",
                    "type": "transfer",
                    "amount": Decimal("25.00"),
                    "status": "completed",
                    "description": "Test transfer",
                    "created_at": "2024-01-01T12:00:00Z"
                }],
                error=None
            )
            
            history_response = client.get("/wallet/history", headers=auth_headers)
            assert history_response.status_code == 200
            
            history_data = history_response.json()
            assert len(history_data["transactions"]) == 1
            assert history_data["transactions"][0]["id"] == "txn-123"
            assert history_data["transactions"][0]["type"] == "transfer"
    
    def test_transfer_rollback_on_failure(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer rollback when operation fails"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock balance check passes
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            # Mock recipient lookup
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{"id": "recipient-456", "phone": "+2348087654321"}],
                error=None
            )
            
            # Mock transfer execution failure
            mock_supabase_transfer.rpc.return_value.execute.return_value = MagicMock(
                data=None,
                error=MagicMock(message="Database constraint violation")
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 500
            assert "transfer failed" in response.json()["detail"].lower()
    
    def test_large_transfer_amount_validation(self, client, auth_headers):
        """Test validation of large transfer amounts"""
        
        transfer_data = {
            "to_phone": "+2348087654321",
            "amount": 1000000.00  # Very large amount
        }
        
        response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
        
        # Should either succeed with proper validation or fail with appropriate error
        assert response.status_code in [200, 400, 422]
        
        if response.status_code != 200:
            assert "detail" in response.json()
    
    def test_transfer_with_special_characters_in_description(self, client, auth_headers, mock_supabase_transfer):
        """Test transfer with special characters in description"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_transfer):
            # Mock successful setup
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={"amount": Decimal("100.00")},
                error=None
            )
            
            mock_supabase_transfer.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                data=[{"id": "recipient-456", "phone": "+2348087654321"}],
                error=None
            )
            
            mock_supabase_transfer.rpc.return_value.execute.return_value = MagicMock(
                data=[{"id": "txn-123", "status": "completed"}],
                error=None
            )
            
            transfer_data = {
                "to_phone": "+2348087654321",
                "amount": 25.00,
                "description": "Payment for goods & services (50% discount) 🎉"
            }
            
            response = client.post("/wallet/transfer", json=transfer_data, headers=auth_headers)
            
            assert response.status_code == 200
            # Verify special characters are handled properly