"""
Unit tests for crypto swap functionality and error handling.

Tests core cryptocurrency functionality including:
- Exchange rate fetching and caching
- Swap execution and validation
- External API integration and error handling
- Transaction recording and history
- Rate limiting and retry logic

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
"""

import pytest
import asyncio
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
import sys
import os
from datetime import datetime, timedelta
import aiohttp

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from services.crypto import CryptoService
from models.crypto import SwapRequest, ExchangeRate
from core.exceptions import ExternalAPIError, InsufficientBalanceError, InvalidSwapError


class TestCryptoService:
    """Unit tests for CryptoService"""
    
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
    def crypto_service(self, mock_supabase):
        """Create CryptoService instance with mocked dependencies"""
        with patch('services.crypto.get_supabase_client', return_value=mock_supabase):
            return CryptoService()
    
    @pytest.fixture
    def mock_http_session(self):
        """Mock aiohttp session"""
        mock_session = AsyncMock()
        mock_response = AsyncMock()
        mock_session.get.return_value.__aenter__.return_value = mock_response
        mock_session.post.return_value.__aenter__.return_value = mock_response
        return mock_session, mock_response
    
    def test_fetch_exchange_rates_success(self, crypto_service, mock_http_session):
        """Test successful exchange rate fetching"""
        # Arrange
        mock_session, mock_response = mock_http_session
        mock_response.status = 200
        mock_response.json.return_value = {
            "rates": {
                "BTC": {"rate": "45000.00", "timestamp": "2024-01-01T12:00:00Z"},
                "ETH": {"rate": "3000.00", "timestamp": "2024-01-01T12:00:00Z"},
                "USDT": {"rate": "1.00", "timestamp": "2024-01-01T12:00:00Z"}
            }
        }
        
        # Act
        with patch('aiohttp.ClientSession', return_value=mock_session):
            result = asyncio.run(crypto_service.fetch_exchange_rates())
        
        # Assert
        assert "BTC" in result
        assert "ETH" in result
        assert "USDT" in result
        assert result["BTC"]["rate"] == Decimal("45000.00")
        assert result["ETH"]["rate"] == Decimal("3000.00")
        assert result["USDT"]["rate"] == Decimal("1.00")
    
    def test_fetch_exchange_rates_api_error(self, crypto_service, mock_http_session):
        """Test exchange rate fetching with API error"""
        # Arrange
        mock_session, mock_response = mock_http_session
        mock_response.status = 500
        mock_response.text.return_value = "Internal Server Error"
        
        # Act & Assert
        with patch('aiohttp.ClientSession', return_value=mock_session):
            with pytest.raises(ExternalAPIError):
                asyncio.run(crypto_service.fetch_exchange_rates())
    
    def test_fetch_exchange_rates_network_error(self, crypto_service, mock_http_session):
        """Test exchange rate fetching with network error"""
        # Arrange
        mock_session, mock_response = mock_http_session
        mock_session.get.side_effect = aiohttp.ClientError("Network error")
        
        # Act & Assert
        with patch('aiohttp.ClientSession', return_value=mock_session):
            with pytest.raises(ExternalAPIError):
                asyncio.run(crypto_service.fetch_exchange_rates())
    
    def test_get_cached_rates_valid(self, crypto_service, mock_supabase):
        """Test getting cached exchange rates when valid"""
        # Arrange
        cached_time = datetime.utcnow() - timedelta(minutes=2)  # 2 minutes ago
        mock_supabase.execute.return_value.data = [{
            "currency": "BTC",
            "rate": Decimal("45000.00"),
            "updated_at": cached_time.isoformat()
        }, {
            "currency": "ETH", 
            "rate": Decimal("3000.00"),
            "updated_at": cached_time.isoformat()
        }]
        
        # Act
        result = asyncio.run(crypto_service.get_cached_rates())
        
        # Assert
        assert len(result) == 2
        assert result["BTC"]["rate"] == Decimal("45000.00")
        assert result["ETH"]["rate"] == Decimal("3000.00")
    
    def test_get_cached_rates_expired(self, crypto_service, mock_supabase):
        """Test getting cached exchange rates when expired"""
        # Arrange
        expired_time = datetime.utcnow() - timedelta(minutes=10)  # 10 minutes ago
        mock_supabase.execute.return_value.data = [{
            "currency": "BTC",
            "rate": Decimal("45000.00"),
            "updated_at": expired_time.isoformat()
        }]
        
        # Act
        result = asyncio.run(crypto_service.get_cached_rates())
        
        # Assert
        assert result == {}  # Should return empty dict for expired rates
    
    def test_execute_swap_sufficient_balance(self, crypto_service, mock_supabase, mock_http_session):
        """Test successful crypto swap execution"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="SWUBS",
            to_currency="BTC",
            amount=Decimal("1000.00")
        )
        
        # Mock balance check
        mock_supabase.execute.return_value.data = [{"amount": Decimal("2000.00")}]
        
        # Mock exchange rate
        mock_session, mock_response = mock_http_session
        mock_response.status = 200
        mock_response.json.return_value = {
            "swap_id": "swap-123",
            "from_amount": "1000.00",
            "to_amount": "0.022222",  # 1000 / 45000
            "rate": "45000.00",
            "status": "completed"
        }
        
        # Mock transaction recording
        mock_supabase.insert.return_value.execute.return_value.data = [{
            "id": "txn-123",
            "type": "crypto_swap",
            "status": "completed"
        }]
        
        # Act
        with patch('aiohttp.ClientSession', return_value=mock_session):
            result = asyncio.run(crypto_service.execute_swap(swap_request))
        
        # Assert
        assert result["status"] == "completed"
        assert result["from_amount"] == Decimal("1000.00")
        assert result["to_amount"] == Decimal("0.022222")
        mock_supabase.insert.assert_called()
    
    def test_execute_swap_insufficient_balance(self, crypto_service, mock_supabase):
        """Test swap execution with insufficient balance"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="SWUBS",
            to_currency="BTC",
            amount=Decimal("3000.00")
        )
        
        # Mock insufficient balance
        mock_supabase.execute.return_value.data = [{"amount": Decimal("2000.00")}]
        
        # Act & Assert
        with pytest.raises(InsufficientBalanceError):
            asyncio.run(crypto_service.execute_swap(swap_request))
    
    def test_execute_swap_external_api_failure(self, crypto_service, mock_supabase, mock_http_session):
        """Test swap execution with external API failure"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="SWUBS",
            to_currency="BTC",
            amount=Decimal("1000.00")
        )
        
        # Mock sufficient balance
        mock_supabase.execute.return_value.data = [{"amount": Decimal("2000.00")}]
        
        # Mock API failure
        mock_session, mock_response = mock_http_session
        mock_response.status = 400
        mock_response.json.return_value = {"error": "Invalid swap parameters"}
        
        # Act & Assert
        with patch('aiohttp.ClientSession', return_value=mock_session):
            with pytest.raises(ExternalAPIError):
                asyncio.run(crypto_service.execute_swap(swap_request))
    
    def test_get_swap_history(self, crypto_service, mock_supabase):
        """Test getting user swap history"""
        # Arrange
        user_id = "user-123"
        page = 1
        limit = 10
        
        # Mock swap history
        mock_supabase.execute.return_value.data = [
            {
                "id": "swap-1",
                "from_currency": "SWUBS",
                "to_currency": "BTC",
                "from_amount": Decimal("1000.00"),
                "to_amount": Decimal("0.022222"),
                "rate": Decimal("45000.00"),
                "status": "completed",
                "created_at": "2024-01-01T12:00:00Z"
            },
            {
                "id": "swap-2",
                "from_currency": "BTC",
                "to_currency": "SWUBS", 
                "from_amount": Decimal("0.01"),
                "to_amount": Decimal("450.00"),
                "rate": Decimal("45000.00"),
                "status": "completed",
                "created_at": "2024-01-02T12:00:00Z"
            }
        ]
        
        # Act
        result = asyncio.run(crypto_service.get_swap_history(user_id, page, limit))
        
        # Assert
        assert len(result) == 2
        assert result[0]["from_currency"] == "SWUBS"
        assert result[0]["to_currency"] == "BTC"
        assert result[1]["from_currency"] == "BTC"
        assert result[1]["to_currency"] == "SWUBS"
        mock_supabase.range.assert_called_with(0, 9)  # page 1, limit 10
    
    def test_calculate_swap_amount(self, crypto_service):
        """Test swap amount calculation"""
        # Arrange
        from_amount = Decimal("1000.00")
        exchange_rate = Decimal("45000.00")
        
        # Act
        result = crypto_service._calculate_swap_amount(from_amount, exchange_rate)
        
        # Assert
        expected = from_amount / exchange_rate
        assert result == expected.quantize(Decimal('0.00000001'))  # 8 decimal places
    
    def test_validate_swap_request_valid(self, crypto_service):
        """Test swap request validation with valid data"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="SWUBS",
            to_currency="BTC",
            amount=Decimal("100.00")
        )
        
        # Act
        result = crypto_service._validate_swap_request(swap_request)
        
        # Assert
        assert result is True
    
    def test_validate_swap_request_invalid_currency(self, crypto_service):
        """Test swap request validation with invalid currency"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="INVALID",
            to_currency="BTC",
            amount=Decimal("100.00")
        )
        
        # Act & Assert
        with pytest.raises(InvalidSwapError):
            crypto_service._validate_swap_request(swap_request)
    
    def test_validate_swap_request_same_currency(self, crypto_service):
        """Test swap request validation with same from/to currency"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="BTC",
            to_currency="BTC",
            amount=Decimal("100.00")
        )
        
        # Act & Assert
        with pytest.raises(InvalidSwapError):
            crypto_service._validate_swap_request(swap_request)
    
    def test_validate_swap_request_zero_amount(self, crypto_service):
        """Test swap request validation with zero amount"""
        # Arrange
        swap_request = SwapRequest(
            user_id="user-123",
            from_currency="SWUBS",
            to_currency="BTC",
            amount=Decimal("0.00")
        )
        
        # Act & Assert
        with pytest.raises(InvalidSwapError):
            crypto_service._validate_swap_request(swap_request)
    
    def test_retry_mechanism_on_temporary_failure(self, crypto_service, mock_http_session):
        """Test retry mechanism on temporary API failures"""
        # Arrange
        mock_session, mock_response = mock_http_session
        
        # First call fails, second succeeds
        mock_response.status = 503  # Service unavailable
        mock_session.get.side_effect = [
            aiohttp.ClientError("Temporary failure"),
            mock_response
        ]
        
        # Mock successful response on retry
        mock_response.status = 200
        mock_response.json.return_value = {
            "rates": {"BTC": {"rate": "45000.00", "timestamp": "2024-01-01T12:00:00Z"}}
        }
        
        # Act
        with patch('aiohttp.ClientSession', return_value=mock_session):
            with patch('asyncio.sleep'):  # Skip actual sleep in tests
                result = asyncio.run(crypto_service.fetch_exchange_rates_with_retry())
        
        # Assert
        assert "BTC" in result
        assert mock_session.get.call_count == 2  # Retried once