import os
import json
import asyncio
import aiohttp
from typing import Optional, List, Dict, Any, Tuple
from decimal import Decimal
from datetime import datetime, timedelta
import logging
from supabase import Client
from app.core.supabase import supabase_client
from app.models.crypto import (
    CryptoType, SwapStatus, ExchangeRate, SwapQuote, CryptoSwap, 
    SwapRequest, SwapExecutionResult, SupportedCurrency, CryptoBalance
)
from app.models.wallet import TransactionType
from app.services.wallet import wallet_service

logger = logging.getLogger(__name__)

class CryptoService:
    """Service for cryptocurrency swap operations and rate management"""
    
    def __init__(self):
        self.client: Client = supabase_client.service_client
        self.rate_cache: Dict[str, ExchangeRate] = {}
        self.cache_duration = timedelta(minutes=5)  # Cache rates for 5 minutes
        
        # External API configurations
        self.quidax_api_key = os.getenv("QUIDAX_API_KEY")
        self.quidax_base_url = "https://api.quidax.com/v1"
        self.binance_base_url = "https://api.binance.com/api/v3"
        
        # Supported currencies configuration
        self.supported_currencies = {
            CryptoType.SWUBS: SupportedCurrency(
                currency=CryptoType.SWUBS,
                name="Swubs Token",
                symbol="SWUBS",
                decimals=2,
                min_swap_amount=Decimal("1.00"),
                max_swap_amount=Decimal("1000000.00"),
                is_available=True
            ),
            CryptoType.NAIRA: SupportedCurrency(
                currency=CryptoType.NAIRA,
                name="Nigerian Naira",
                symbol="NGN",
                decimals=2,
                min_swap_amount=Decimal("100.00"),
                max_swap_amount=Decimal("10000000.00"),
                is_available=True
            ),
            CryptoType.BITCOIN: SupportedCurrency(
                currency=CryptoType.BITCOIN,
                name="Bitcoin",
                symbol="BTC",
                decimals=8,
                min_swap_amount=Decimal("0.00001000"),
                max_swap_amount=Decimal("10.00000000"),
                is_available=True
            ),
            CryptoType.ETHEREUM: SupportedCurrency(
                currency=CryptoType.ETHEREUM,
                name="Ethereum",
                symbol="ETH",
                decimals=8,
                min_swap_amount=Decimal("0.00100000"),
                max_swap_amount=Decimal("100.00000000"),
                is_available=True
            ),
            CryptoType.USDT: SupportedCurrency(
                currency=CryptoType.USDT,
                name="Tether USD",
                symbol="USDT",
                decimals=6,
                min_swap_amount=Decimal("1.000000"),
                max_swap_amount=Decimal("100000.000000"),
                is_available=True
            )
        }
    
    async def get_supported_currencies(self) -> List[SupportedCurrency]:
        """Get list of supported currencies for swapping"""
        return list(self.supported_currencies.values())
    
    async def get_exchange_rates(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType,
        force_refresh: bool = False
    ) -> Optional[ExchangeRate]:
        """Get current exchange rate between two currencies"""
        try:
            cache_key = f"{from_currency.value}_{to_currency.value}"
            
            # Check cache first
            if not force_refresh and cache_key in self.rate_cache:
                cached_rate = self.rate_cache[cache_key]
                if datetime.utcnow() < cached_rate.expires_at:
                    return cached_rate
            
            # Fetch fresh rate from external APIs
            rate = await self._fetch_exchange_rate(from_currency, to_currency)
            
            if rate:
                # Cache the rate
                self.rate_cache[cache_key] = rate
                
                # Store in database for historical tracking
                await self._store_exchange_rate(rate)
            
            return rate
            
        except Exception as e:
            logger.error(f"Error getting exchange rate {from_currency} to {to_currency}: {e}")
            return None
    
    async def _fetch_exchange_rate(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType
    ) -> Optional[ExchangeRate]:
        """Fetch exchange rate from external APIs"""
        try:
            # Handle SWUBS token conversions (mock rates for demo)
            if from_currency == CryptoType.SWUBS or to_currency == CryptoType.SWUBS:
                return await self._get_swubs_exchange_rate(from_currency, to_currency)
            
            # Handle fiat to crypto conversions
            if from_currency == CryptoType.NAIRA or to_currency == CryptoType.NAIRA:
                return await self._get_naira_exchange_rate(from_currency, to_currency)
            
            # Handle crypto to crypto conversions
            return await self._get_crypto_exchange_rate(from_currency, to_currency)
            
        except Exception as e:
            logger.error(f"Error fetching exchange rate: {e}")
            return None
    
    async def _get_swubs_exchange_rate(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType
    ) -> Optional[ExchangeRate]:
        """Get SWUBS token exchange rates (mock implementation)"""
        # Mock exchange rates for SWUBS token
        swubs_rates = {
            CryptoType.NAIRA: Decimal("100.00"),  # 1 SWUBS = 100 NGN
            CryptoType.USDT: Decimal("0.25"),     # 1 SWUBS = 0.25 USDT
            CryptoType.BITCOIN: Decimal("0.00000625"),  # 1 SWUBS = 0.00000625 BTC
            CryptoType.ETHEREUM: Decimal("0.0001"),     # 1 SWUBS = 0.0001 ETH
        }
        
        if from_currency == CryptoType.SWUBS and to_currency in swubs_rates:
            rate = swubs_rates[to_currency]
        elif to_currency == CryptoType.SWUBS and from_currency in swubs_rates:
            rate = Decimal("1") / swubs_rates[from_currency]
        else:
            return None
        
        return ExchangeRate(
            from_currency=from_currency,
            to_currency=to_currency,
            rate=rate,
            provider="swubs_internal",
            timestamp=datetime.utcnow(),
            expires_at=datetime.utcnow() + self.cache_duration
        )
    
    async def _get_naira_exchange_rate(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType
    ) -> Optional[ExchangeRate]:
        """Get Naira exchange rates from Quidax API"""
        try:
            if not self.quidax_api_key:
                logger.warning("Quidax API key not configured, using mock rates")
                return await self._get_mock_naira_rate(from_currency, to_currency)
            
            # Map currencies to Quidax symbols
            currency_map = {
                CryptoType.BITCOIN: "btc",
                CryptoType.ETHEREUM: "eth",
                CryptoType.USDT: "usdt"
            }
            
            if from_currency == CryptoType.NAIRA and to_currency in currency_map:
                symbol = f"{currency_map[to_currency]}ngn"
                rate_data = await self._fetch_quidax_rate(symbol)
                if rate_data:
                    # Convert sell price to rate (1 NGN = X crypto)
                    rate = Decimal("1") / Decimal(str(rate_data["sell_price"]))
                    return ExchangeRate(
                        from_currency=from_currency,
                        to_currency=to_currency,
                        rate=rate,
                        provider="quidax",
                        timestamp=datetime.utcnow(),
                        expires_at=datetime.utcnow() + self.cache_duration
                    )
            
            elif to_currency == CryptoType.NAIRA and from_currency in currency_map:
                symbol = f"{currency_map[from_currency]}ngn"
                rate_data = await self._fetch_quidax_rate(symbol)
                if rate_data:
                    # Use buy price (1 crypto = X NGN)
                    rate = Decimal(str(rate_data["buy_price"]))
                    return ExchangeRate(
                        from_currency=from_currency,
                        to_currency=to_currency,
                        rate=rate,
                        provider="quidax",
                        timestamp=datetime.utcnow(),
                        expires_at=datetime.utcnow() + self.cache_duration
                    )
            
            return None
            
        except Exception as e:
            logger.error(f"Error getting Naira exchange rate: {e}")
            return await self._get_mock_naira_rate(from_currency, to_currency)
    
    async def _fetch_quidax_rate(self, symbol: str) -> Optional[Dict[str, Any]]:
        """Fetch rate from Quidax API"""
        try:
            headers = {
                "Authorization": f"Bearer {self.quidax_api_key}",
                "Content-Type": "application/json"
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"{self.quidax_base_url}/markets/tickers/{symbol}",
                    headers=headers,
                    timeout=aiohttp.ClientTimeout(total=10)
                ) as response:
                    if response.status == 200:
                        data = await response.json()
                        return data.get("data", {}).get("ticker")
            
            return None
            
        except Exception as e:
            logger.error(f"Error fetching Quidax rate for {symbol}: {e}")
            return None
    
    async def _get_crypto_exchange_rate(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType
    ) -> Optional[ExchangeRate]:
        """Get crypto-to-crypto exchange rates from Binance API"""
        try:
            # Map currencies to Binance symbols
            currency_map = {
                CryptoType.BITCOIN: "BTC",
                CryptoType.ETHEREUM: "ETH",
                CryptoType.USDT: "USDT"
            }
            
            if from_currency not in currency_map or to_currency not in currency_map:
                return None
            
            from_symbol = currency_map[from_currency]
            to_symbol = currency_map[to_currency]
            
            # Try direct pair first
            symbol = f"{from_symbol}{to_symbol}"
            rate_data = await self._fetch_binance_rate(symbol)
            
            if rate_data:
                rate = Decimal(str(rate_data["price"]))
                return ExchangeRate(
                    from_currency=from_currency,
                    to_currency=to_currency,
                    rate=rate,
                    provider="binance",
                    timestamp=datetime.utcnow(),
                    expires_at=datetime.utcnow() + self.cache_duration
                )
            
            # Try reverse pair
            reverse_symbol = f"{to_symbol}{from_symbol}"
            rate_data = await self._fetch_binance_rate(reverse_symbol)
            
            if rate_data:
                rate = Decimal("1") / Decimal(str(rate_data["price"]))
                return ExchangeRate(
                    from_currency=from_currency,
                    to_currency=to_currency,
                    rate=rate,
                    provider="binance",
                    timestamp=datetime.utcnow(),
                    expires_at=datetime.utcnow() + self.cache_duration
                )
            
            return None
            
        except Exception as e:
            logger.error(f"Error getting crypto exchange rate: {e}")
            return None
    
    async def _fetch_binance_rate(self, symbol: str) -> Optional[Dict[str, Any]]:
        """Fetch rate from Binance API"""
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"{self.binance_base_url}/ticker/price?symbol={symbol}",
                    timeout=aiohttp.ClientTimeout(total=10)
                ) as response:
                    if response.status == 200:
                        return await response.json()
            
            return None
            
        except Exception as e:
            logger.error(f"Error fetching Binance rate for {symbol}: {e}")
            return None
    
    async def _get_mock_naira_rate(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType
    ) -> Optional[ExchangeRate]:
        """Get mock Naira exchange rates for development"""
        mock_rates = {
            (CryptoType.NAIRA, CryptoType.BITCOIN): Decimal("0.000000016"),  # 1 NGN = 0.000000016 BTC
            (CryptoType.BITCOIN, CryptoType.NAIRA): Decimal("62500000"),     # 1 BTC = 62.5M NGN
            (CryptoType.NAIRA, CryptoType.ETHEREUM): Decimal("0.00000025"),  # 1 NGN = 0.00000025 ETH
            (CryptoType.ETHEREUM, CryptoType.NAIRA): Decimal("4000000"),     # 1 ETH = 4M NGN
            (CryptoType.NAIRA, CryptoType.USDT): Decimal("0.00063"),         # 1 NGN = 0.00063 USDT
            (CryptoType.USDT, CryptoType.NAIRA): Decimal("1587"),            # 1 USDT = 1587 NGN
        }
        
        rate_key = (from_currency, to_currency)
        if rate_key in mock_rates:
            return ExchangeRate(
                from_currency=from_currency,
                to_currency=to_currency,
                rate=mock_rates[rate_key],
                provider="mock",
                timestamp=datetime.utcnow(),
                expires_at=datetime.utcnow() + self.cache_duration
            )
        
        return None
    
    async def get_swap_quote(
        self, 
        from_currency: CryptoType, 
        to_currency: CryptoType, 
        from_amount: Decimal
    ) -> Optional[SwapQuote]:
        """Get a swap quote with current rates and fees"""
        try:
            # Validate currencies
            if (from_currency not in self.supported_currencies or 
                to_currency not in self.supported_currencies):
                return None
            
            # Validate amount limits
            currency_config = self.supported_currencies[from_currency]
            if (from_amount < currency_config.min_swap_amount or 
                from_amount > currency_config.max_swap_amount):
                return None
            
            # Get current exchange rate
            exchange_rate = await self.get_exchange_rates(from_currency, to_currency)
            if not exchange_rate:
                return None
            
            # Calculate amounts
            gross_to_amount = from_amount * exchange_rate.rate
            
            # Calculate fees (1% for crypto swaps, 0.5% for SWUBS swaps)
            fee_rate = Decimal("0.005") if from_currency == CryptoType.SWUBS or to_currency == CryptoType.SWUBS else Decimal("0.01")
            fee_amount = gross_to_amount * fee_rate
            net_to_amount = gross_to_amount - fee_amount
            
            # Generate quote ID
            quote_id = f"quote_{int(datetime.utcnow().timestamp())}_{from_currency.value}_{to_currency.value}"
            
            return SwapQuote(
                from_currency=from_currency,
                to_currency=to_currency,
                from_amount=from_amount,
                to_amount=net_to_amount,
                exchange_rate=exchange_rate.rate,
                fee_amount=fee_amount,
                provider=exchange_rate.provider,
                quote_id=quote_id,
                expires_at=datetime.utcnow() + timedelta(minutes=10),
                estimated_completion="2-5 minutes"
            )
            
        except Exception as e:
            logger.error(f"Error getting swap quote: {e}")
            return None
    
    async def execute_swap(
        self, 
        user_id: str, 
        swap_request: SwapRequest
    ) -> SwapExecutionResult:
        """Execute a cryptocurrency swap"""
        try:
            # Get fresh quote
            quote = await self.get_swap_quote(
                swap_request.from_currency,
                swap_request.to_currency,
                swap_request.from_amount
            )
            
            if not quote:
                return SwapExecutionResult(
                    success=False,
                    status=SwapStatus.FAILED,
                    message="Unable to get current exchange rate"
                )
            
            # Validate quote if provided
            if swap_request.quote_id and swap_request.quote_id != quote.quote_id:
                # Check if quote is still valid (within 10 minutes)
                if datetime.utcnow() > quote.expires_at:
                    return SwapExecutionResult(
                        success=False,
                        status=SwapStatus.FAILED,
                        message="Quote has expired, please get a new quote"
                    )
            
            # Create swap record
            swap_id = await self._create_swap_record(user_id, quote, swap_request)
            if not swap_id:
                return SwapExecutionResult(
                    success=False,
                    status=SwapStatus.FAILED,
                    message="Failed to create swap record"
                )
            
            # Handle SWUBS token swaps (internal)
            if (swap_request.from_currency == CryptoType.SWUBS or 
                swap_request.to_currency == CryptoType.SWUBS):
                return await self._execute_swubs_swap(swap_id, user_id, quote)
            
            # Handle external crypto swaps
            return await self._execute_external_swap(swap_id, user_id, quote)
            
        except Exception as e:
            logger.error(f"Error executing swap: {e}")
            return SwapExecutionResult(
                success=False,
                status=SwapStatus.FAILED,
                message="Internal server error during swap execution"
            )
    
    async def _create_swap_record(
        self, 
        user_id: str, 
        quote: SwapQuote, 
        swap_request: SwapRequest
    ) -> Optional[str]:
        """Create a swap record in the database"""
        try:
            swap_data = {
                "user_id": user_id,
                "from_currency": quote.from_currency.value,
                "to_currency": quote.to_currency.value,
                "from_amount": float(quote.from_amount),
                "to_amount": float(quote.to_amount),
                "exchange_rate": float(quote.exchange_rate),
                "fee_amount": float(quote.fee_amount),
                "status": SwapStatus.PENDING.value,
                "provider": quote.provider,
                "quote_id": quote.quote_id,
                "metadata": {
                    "user_notes": swap_request.user_notes,
                    "estimated_completion": quote.estimated_completion
                }
            }
            
            result = self.client.table("crypto_swaps").insert(swap_data).execute()
            
            if result.data and len(result.data) > 0:
                return result.data[0]["id"]
            return None
            
        except Exception as e:
            logger.error(f"Error creating swap record: {e}")
            return None
    
    async def _execute_swubs_swap(
        self, 
        swap_id: str, 
        user_id: str, 
        quote: SwapQuote
    ) -> SwapExecutionResult:
        """Execute SWUBS token swap (internal balance update)"""
        try:
            # Update swap status to processing
            await self._update_swap_status(swap_id, SwapStatus.PROCESSING)
            
            # Handle SWUBS to other currency
            if quote.from_currency == CryptoType.SWUBS:
                # Check user balance
                user_balance = await wallet_service.get_balance(user_id)
                if not user_balance or user_balance.amount < quote.from_amount:
                    await self._update_swap_status(
                        swap_id, 
                        SwapStatus.FAILED, 
                        "Insufficient SWUBS balance"
                    )
                    return SwapExecutionResult(
                        success=False,
                        swap_id=swap_id,
                        status=SwapStatus.FAILED,
                        message="Insufficient SWUBS balance"
                    )
                
                # Deduct SWUBS from balance
                deduct_success = await wallet_service.update_balance(user_id, -quote.from_amount)
                if not deduct_success:
                    await self._update_swap_status(
                        swap_id, 
                        SwapStatus.FAILED, 
                        "Failed to deduct SWUBS balance"
                    )
                    return SwapExecutionResult(
                        success=False,
                        swap_id=swap_id,
                        status=SwapStatus.FAILED,
                        message="Failed to process swap"
                    )
            
            # Handle other currency to SWUBS
            elif quote.to_currency == CryptoType.SWUBS:
                # Add SWUBS to balance
                add_success = await wallet_service.update_balance(user_id, quote.to_amount)
                if not add_success:
                    await self._update_swap_status(
                        swap_id, 
                        SwapStatus.FAILED, 
                        "Failed to add SWUBS balance"
                    )
                    return SwapExecutionResult(
                        success=False,
                        swap_id=swap_id,
                        status=SwapStatus.FAILED,
                        message="Failed to process swap"
                    )
            
            # Create transaction record
            transaction_id = await wallet_service.create_transaction(
                transaction_type=TransactionType.CRYPTO_SWAP,
                amount=quote.from_amount,
                from_user_id=user_id,
                metadata={
                    "swap_id": swap_id,
                    "from_currency": quote.from_currency.value,
                    "to_currency": quote.to_currency.value,
                    "to_amount": float(quote.to_amount),
                    "exchange_rate": float(quote.exchange_rate),
                    "fee_amount": float(quote.fee_amount)
                }
            )
            
            # Update swap record with transaction ID and completion
            await self._complete_swap(swap_id, transaction_id)
            
            return SwapExecutionResult(
                success=True,
                swap_id=swap_id,
                status=SwapStatus.COMPLETED,
                message=f"Successfully swapped {quote.from_amount} {quote.from_currency.value.upper()} to {quote.to_amount} {quote.to_currency.value.upper()}",
                estimated_completion="Completed"
            )
            
        except Exception as e:
            logger.error(f"Error executing SWUBS swap: {e}")
            await self._update_swap_status(swap_id, SwapStatus.FAILED, str(e))
            return SwapExecutionResult(
                success=False,
                swap_id=swap_id,
                status=SwapStatus.FAILED,
                message="Failed to execute swap"
            )
    
    async def _execute_external_swap(
        self, 
        swap_id: str, 
        user_id: str, 
        quote: SwapQuote
    ) -> SwapExecutionResult:
        """Execute external cryptocurrency swap (mock implementation)"""
        try:
            # Update swap status to processing
            await self._update_swap_status(swap_id, SwapStatus.PROCESSING)
            
            # Mock external API call
            await asyncio.sleep(1)  # Simulate API call delay
            
            # Mock external swap ID
            external_id = f"ext_{int(datetime.utcnow().timestamp())}"
            
            # Update swap with external ID
            await self._update_swap_external_id(swap_id, external_id)
            
            # Simulate processing time
            await asyncio.sleep(2)
            
            # Mock successful completion
            transaction_id = await wallet_service.create_transaction(
                transaction_type=TransactionType.CRYPTO_SWAP,
                amount=quote.from_amount,
                from_user_id=user_id,
                metadata={
                    "swap_id": swap_id,
                    "external_id": external_id,
                    "from_currency": quote.from_currency.value,
                    "to_currency": quote.to_currency.value,
                    "to_amount": float(quote.to_amount),
                    "exchange_rate": float(quote.exchange_rate),
                    "fee_amount": float(quote.fee_amount),
                    "provider": quote.provider
                }
            )
            
            # Complete the swap
            await self._complete_swap(swap_id, transaction_id, external_id)
            
            return SwapExecutionResult(
                success=True,
                swap_id=swap_id,
                external_id=external_id,
                status=SwapStatus.COMPLETED,
                message=f"Successfully swapped {quote.from_amount} {quote.from_currency.value.upper()} to {quote.to_amount} {quote.to_currency.value.upper()}",
                estimated_completion="Completed"
            )
            
        except Exception as e:
            logger.error(f"Error executing external swap: {e}")
            await self._update_swap_status(swap_id, SwapStatus.FAILED, str(e))
            return SwapExecutionResult(
                success=False,
                swap_id=swap_id,
                status=SwapStatus.FAILED,
                message="Failed to execute external swap"
            )
    
    async def _update_swap_status(
        self, 
        swap_id: str, 
        status: SwapStatus, 
        error_message: Optional[str] = None
    ) -> bool:
        """Update swap status in database"""
        try:
            update_data = {
                "status": status.value,
                "updated_at": datetime.utcnow().isoformat()
            }
            
            if error_message:
                update_data["error_message"] = error_message
            
            if status == SwapStatus.COMPLETED:
                update_data["completed_at"] = datetime.utcnow().isoformat()
            
            result = self.client.table("crypto_swaps").update(update_data).eq("id", swap_id).execute()
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error updating swap status: {e}")
            return False
    
    async def _update_swap_external_id(self, swap_id: str, external_id: str) -> bool:
        """Update swap with external ID"""
        try:
            result = self.client.table("crypto_swaps").update({
                "external_id": external_id,
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", swap_id).execute()
            
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error updating swap external ID: {e}")
            return False
    
    async def _complete_swap(
        self, 
        swap_id: str, 
        transaction_id: Optional[str] = None, 
        external_id: Optional[str] = None
    ) -> bool:
        """Mark swap as completed"""
        try:
            update_data = {
                "status": SwapStatus.COMPLETED.value,
                "completed_at": datetime.utcnow().isoformat(),
                "updated_at": datetime.utcnow().isoformat()
            }
            
            if transaction_id:
                update_data["transaction_id"] = transaction_id
            
            if external_id:
                update_data["external_id"] = external_id
            
            result = self.client.table("crypto_swaps").update(update_data).eq("id", swap_id).execute()
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error completing swap: {e}")
            return False
    
    async def _store_exchange_rate(self, rate: ExchangeRate) -> bool:
        """Store exchange rate in database for historical tracking"""
        try:
            rate_data = {
                "from_currency": rate.from_currency.value,
                "to_currency": rate.to_currency.value,
                "rate": float(rate.rate),
                "provider": rate.provider,
                "timestamp": rate.timestamp.isoformat()
            }
            
            result = self.client.table("exchange_rates").insert(rate_data).execute()
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error storing exchange rate: {e}")
            return False
    
    async def get_swap_history(
        self, 
        user_id: str, 
        page: int = 1, 
        page_size: int = 20,
        status: Optional[SwapStatus] = None,
        from_currency: Optional[CryptoType] = None,
        to_currency: Optional[CryptoType] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None
    ) -> Tuple[List[CryptoSwap], int]:
        """Get paginated swap history for a user"""
        try:
            # Calculate offset
            offset = (page - 1) * page_size
            
            # Build base query
            query = self.client.table("crypto_swaps").select("*").eq("user_id", user_id)
            count_query = self.client.table("crypto_swaps").select("id", count="exact").eq("user_id", user_id)
            
            # Apply filters
            if status:
                query = query.eq("status", status.value)
                count_query = count_query.eq("status", status.value)
            
            if from_currency:
                query = query.eq("from_currency", from_currency.value)
                count_query = count_query.eq("from_currency", from_currency.value)
            
            if to_currency:
                query = query.eq("to_currency", to_currency.value)
                count_query = count_query.eq("to_currency", to_currency.value)
            
            if date_from:
                query = query.gte("created_at", f"{date_from}T00:00:00Z")
                count_query = count_query.gte("created_at", f"{date_from}T00:00:00Z")
            
            if date_to:
                query = query.lte("created_at", f"{date_to}T23:59:59Z")
                count_query = count_query.lte("created_at", f"{date_to}T23:59:59Z")
            
            # Execute queries
            result = query.order("created_at", desc=True).range(offset, offset + page_size - 1).execute()
            count_result = count_query.execute()
            
            swaps = []
            if result.data:
                for swap_data in result.data:
                    swaps.append(CryptoSwap(
                        id=swap_data["id"],
                        user_id=swap_data["user_id"],
                        from_currency=CryptoType(swap_data["from_currency"]),
                        to_currency=CryptoType(swap_data["to_currency"]),
                        from_amount=Decimal(str(swap_data["from_amount"])),
                        to_amount=Decimal(str(swap_data["to_amount"])),
                        exchange_rate=Decimal(str(swap_data["exchange_rate"])),
                        fee_amount=Decimal(str(swap_data["fee_amount"])),
                        status=SwapStatus(swap_data["status"]),
                        provider=swap_data["provider"],
                        external_id=swap_data.get("external_id"),
                        quote_id=swap_data.get("quote_id"),
                        transaction_id=swap_data.get("transaction_id"),
                        error_message=swap_data.get("error_message"),
                        metadata=swap_data.get("metadata", {}),
                        created_at=datetime.fromisoformat(swap_data["created_at"].replace('Z', '+00:00')),
                        updated_at=datetime.fromisoformat(swap_data["updated_at"].replace('Z', '+00:00')),
                        completed_at=datetime.fromisoformat(swap_data["completed_at"].replace('Z', '+00:00')) if swap_data.get("completed_at") else None
                    ))
            
            total_count = count_result.count if count_result.count else 0
            
            return swaps, total_count
            
        except Exception as e:
            logger.error(f"Error getting swap history for user {user_id}: {e}")
            return [], 0
    
    async def get_swap_by_id(self, swap_id: str, user_id: str) -> Optional[CryptoSwap]:
        """Get a specific swap by ID if user owns it"""
        try:
            result = self.client.table("crypto_swaps").select("*").eq("id", swap_id).eq("user_id", user_id).single().execute()
            
            if result.data:
                swap_data = result.data
                return CryptoSwap(
                    id=swap_data["id"],
                    user_id=swap_data["user_id"],
                    from_currency=CryptoType(swap_data["from_currency"]),
                    to_currency=CryptoType(swap_data["to_currency"]),
                    from_amount=Decimal(str(swap_data["from_amount"])),
                    to_amount=Decimal(str(swap_data["to_amount"])),
                    exchange_rate=Decimal(str(swap_data["exchange_rate"])),
                    fee_amount=Decimal(str(swap_data["fee_amount"])),
                    status=SwapStatus(swap_data["status"]),
                    provider=swap_data["provider"],
                    external_id=swap_data.get("external_id"),
                    quote_id=swap_data.get("quote_id"),
                    transaction_id=swap_data.get("transaction_id"),
                    error_message=swap_data.get("error_message"),
                    metadata=swap_data.get("metadata", {}),
                    created_at=datetime.fromisoformat(swap_data["created_at"].replace('Z', '+00:00')),
                    updated_at=datetime.fromisoformat(swap_data["updated_at"].replace('Z', '+00:00')),
                    completed_at=datetime.fromisoformat(swap_data["completed_at"].replace('Z', '+00:00')) if swap_data.get("completed_at") else None
                )
            
            return None
            
        except Exception as e:
            logger.error(f"Error getting swap {swap_id}: {e}")
            return None

# Global crypto service instance
crypto_service = CryptoService()