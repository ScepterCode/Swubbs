from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from decimal import Decimal
from enum import Enum

class EscrowStatus(str, Enum):
    LOCKED = "locked"
    RELEASED = "released"
    EXPIRED = "expired"
    DISPUTED = "disputed"

class Escrow(BaseModel):
    id: str
    transaction_id: str
    buyer_id: str
    seller_id: str
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    pin_hash: Optional[str] = None
    status: EscrowStatus
    expires_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

class EscrowCreateRequest(BaseModel):
    seller_id: str
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    product_id: Optional[str] = None
    expires_in_hours: int = Field(default=72, ge=1, le=168)  # 1 hour to 1 week
    description: Optional[str] = None

class EscrowReleaseRequest(BaseModel):
    escrow_id: str
    pin: str = Field(..., min_length=4, max_length=8)

class EscrowStatusUpdate(BaseModel):
    status: EscrowStatus
    reason: Optional[str] = None

class EscrowResponse(BaseModel):
    escrow: Escrow
    pin: Optional[str] = None  # Only returned on creation for seller
    message: str