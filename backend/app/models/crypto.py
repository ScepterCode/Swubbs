from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from decimal import Decimal
from enum import Enum

class CryptoType(str, Enum):
    BITCOIN = "bitcoin"
    ETHEREUM = "ethereum"
    USDT = "usdt"
    NAIRA = "naira"
    SWUBS = "swubs"

class SwapStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"

class ExchangeRate(BaseModel):
    from_currency: CryptoType
    to_currency: CryptoType
    rate: Decimal = Field(..., decimal_places=8, gt=0)
    provider: str
    timestamp: datetime
    expires_at: datetime

class SwapQuote(BaseModel):
    from_currency: CryptoType
    to_currency: CryptoType
    from_amount: Decimal = Field(..., decimal_places=8, gt=0)
    to_amount: Decimal = Field(..., decimal_places=8, gt=0)
    exchange_rate: Decimal = Field(..., decimal_places=8, gt=0)
    fee_amount: Decimal = Field(..., decimal_places=8, ge=0)
    provider: str
    quote_id: str
    expires_at: datetime
    estimated_completion: Optional[str] = None

class SwapRequest(BaseModel):
    from_currency: CryptoType
    to_currency: CryptoType
    from_amount: Decimal = Field(..., decimal_places=8, gt=0)
    quote_id: Optional[str] = None
    user_notes: Optional[str] = Field(None, max_length=500)

class CryptoSwap(BaseModel):
    id: str
    user_id: str
    from_currency: CryptoType
    to_currency: CryptoType
    from_amount: Decimal = Field(..., decimal_places=8)
    to_amount: Decimal = Field(..., decimal_places=8)
    exchange_rate: Decimal = Field(..., decimal_places=8)
    fee_amount: Decimal = Field(..., decimal_places=8)
    status: SwapStatus
    provider: str
    external_id: Optional[str] = None
    quote_id: Optional[str] = None
    transaction_id: Optional[str] = None
    error_message: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None

class SwapHistoryFilter(BaseModel):
    status: Optional[SwapStatus] = None
    from_currency: Optional[CryptoType] = None
    to_currency: Optional[CryptoType] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None

class SwapHistoryResponse(BaseModel):
    swaps: List[CryptoSwap]
    total_count: int
    page: int
    page_size: int
    has_next: bool

class CryptoBalance(BaseModel):
    currency: CryptoType
    balance: Decimal = Field(..., decimal_places=8)
    usd_value: Optional[Decimal] = Field(None, decimal_places=2)
    last_updated: datetime

class SupportedCurrency(BaseModel):
    currency: CryptoType
    name: str
    symbol: str
    decimals: int
    min_swap_amount: Decimal
    max_swap_amount: Decimal
    is_available: bool = True

class ExchangeRateResponse(BaseModel):
    rates: List[ExchangeRate]
    last_updated: datetime
    cache_expires_at: datetime

class SwapExecutionResult(BaseModel):
    success: bool
    swap_id: Optional[str] = None
    external_id: Optional[str] = None
    status: SwapStatus
    message: str
    estimated_completion: Optional[str] = None
    error_details: Optional[Dict[str, Any]] = None