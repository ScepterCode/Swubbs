from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from decimal import Decimal
from enum import Enum

class ProductStatus(str, Enum):
    AVAILABLE = "available"
    SOLD = "sold"
    INACTIVE = "inactive"

class Product(BaseModel):
    id: str
    seller_id: str
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    price: Decimal = Field(..., decimal_places=2, gt=0)
    category: Optional[str] = Field(None, max_length=100)
    sub_brand: Optional[str] = Field(None, max_length=100)
    image_urls: List[str] = Field(default_factory=list)
    is_available: bool = True
    created_at: datetime
    updated_at: datetime

class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    price: Decimal = Field(..., decimal_places=2, gt=0)
    category: Optional[str] = Field(None, max_length=100)
    sub_brand: Optional[str] = Field(None, max_length=100)
    image_urls: List[str] = Field(default_factory=list)

class ProductUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    price: Optional[Decimal] = Field(None, decimal_places=2, gt=0)
    category: Optional[str] = Field(None, max_length=100)
    sub_brand: Optional[str] = Field(None, max_length=100)
    image_urls: Optional[List[str]] = None
    is_available: Optional[bool] = None

class ProductFilter(BaseModel):
    category: Optional[str] = None
    sub_brand: Optional[str] = None
    search: Optional[str] = None
    min_price: Optional[Decimal] = Field(None, decimal_places=2, ge=0)
    max_price: Optional[Decimal] = Field(None, decimal_places=2, ge=0)
    seller_id: Optional[str] = None
    is_available: Optional[bool] = True

class ProductListResponse(BaseModel):
    products: List[Product]
    total_count: int
    page: int
    page_size: int
    has_next: bool

class PurchaseRequest(BaseModel):
    product_id: str
    use_escrow: bool = True
    buyer_notes: Optional[str] = Field(None, max_length=500)

class PurchaseResponse(BaseModel):
    transaction_id: str
    escrow_id: Optional[str] = None
    product: Product
    total_amount: Decimal
    status: str
    message: str

class ImageUploadResponse(BaseModel):
    url: str
    public_url: str
    message: str