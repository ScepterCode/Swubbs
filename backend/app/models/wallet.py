from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from decimal import Decimal
from enum import Enum

class TransactionType(str, Enum):
    TRANSFER = "transfer"
    PURCHASE = "purchase"
    COMMISSION = "commission"
    CRYPTO_SWAP = "crypto_swap"

class TransactionStatus(str, Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"

class Balance(BaseModel):
    user_id: str
    amount: Decimal = Field(..., decimal_places=2)
    updated_at: datetime

class Transaction(BaseModel):
    id: str
    type: TransactionType
    from_user_id: Optional[str] = None
    to_user_id: Optional[str] = None
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    status: TransactionStatus
    metadata: Optional[dict] = None
    created_at: datetime
    updated_at: datetime

class TransferRequest(BaseModel):
    to_phone: str = Field(..., pattern=r'^\+234\d{10}$')
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    description: Optional[str] = None

class BalanceUpdateRequest(BaseModel):
    amount: Decimal = Field(..., decimal_places=2)

class TransactionHistoryResponse(BaseModel):
    transactions: List[Transaction]
    total_count: int
    page: int
    page_size: int
    has_next: bool

class TransactionFilter(BaseModel):
    transaction_type: Optional[TransactionType] = None
    status: Optional[TransactionStatus] = None
    search: Optional[str] = None
    date_from: Optional[str] = Field(None, pattern=r'^\d{4}-\d{2}-\d{2}$')
    date_to: Optional[str] = Field(None, pattern=r'^\d{4}-\d{2}-\d{2}$')

class TransactionStatusUpdate(BaseModel):
    status: TransactionStatus
    metadata: Optional[dict] = None