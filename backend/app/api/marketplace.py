from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from fastapi.security import HTTPBearer
from typing import List, Optional
from app.core.auth import get_current_user
from app.services.marketplace import MarketplaceService
from app.models.marketplace import (
    Product, ProductCreate, ProductUpdate, ProductFilter, 
    ProductListResponse, PurchaseRequest, PurchaseResponse,
    ImageUploadResponse
)

router = APIRouter()
security = HTTPBearer()
marketplace_service = MarketplaceService()

@router.post("/products", response_model=Product)
async def create_product(
    product_data: ProductCreate,
    current_user: dict = Depends(get_current_user)
):
    """Create a new product listing"""
    try:
        user_id = current_user["sub"]
        product = await marketplace_service.create_product(user_id, product_data)
        return product
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/products/{product_id}", response_model=Product)
async def get_product(product_id: str):
    """Get a product by ID"""
    product = await marketplace_service.get_product(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

@router.put("/products/{product_id}", response_model=Product)
async def update_product(
    product_id: str,
    update_data: ProductUpdate,
    current_user: dict = Depends(get_current_user)
):
    """Update a product (only by the seller)"""
    try:
        user_id = current_user["sub"]
        product = await marketplace_service.update_product(product_id, user_id, update_data)
        if not product:
            raise HTTPException(status_code=404, detail="Product not found or unauthorized")
        return product
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.delete("/products/{product_id}")
async def delete_product(
    product_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Delete a product (only by the seller)"""
    try:
        user_id = current_user["sub"]
        success = await marketplace_service.delete_product(product_id, user_id)
        if not success:
            raise HTTPException(status_code=404, detail="Product not found or unauthorized")
        return {"message": "Product deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/products", response_model=ProductListResponse)
async def list_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    category: Optional[str] = Query(None),
    sub_brand: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    min_price: Optional[float] = Query(None, ge=0),
    max_price: Optional[float] = Query(None, ge=0),
    seller_id: Optional[str] = Query(None),
    is_available: Optional[bool] = Query(True)
):
    """List products with filtering and pagination"""
    try:
        filters = ProductFilter(
            category=category,
            sub_brand=sub_brand,
            search=search,
            min_price=min_price,
            max_price=max_price,
            seller_id=seller_id,
            is_available=is_available
        )
        
        products, total_count = await marketplace_service.list_products(filters, page, page_size)
        
        has_next = (page * page_size) < total_count
        
        return ProductListResponse(
            products=products,
            total_count=total_count,
            page=page,
            page_size=page_size,
            has_next=has_next
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/search", response_model=ProductListResponse)
async def search_products(
    q: str = Query(..., min_length=1),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100)
):
    """Search products by name and description"""
    try:
        products, total_count = await marketplace_service.search_products(q, page, page_size)
        
        has_next = (page * page_size) < total_count
        
        return ProductListResponse(
            products=products,
            total_count=total_count,
            page=page,
            page_size=page_size,
            has_next=has_next
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/categories", response_model=List[str])
async def get_categories():
    """Get all unique categories"""
    try:
        categories = await marketplace_service.get_categories()
        return categories
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/sub-brands", response_model=List[str])
async def get_sub_brands(category: Optional[str] = Query(None)):
    """Get all unique sub-brands, optionally filtered by category"""
    try:
        sub_brands = await marketplace_service.get_sub_brands(category)
        return sub_brands
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/purchase", response_model=PurchaseResponse)
async def purchase_product(
    purchase_request: PurchaseRequest,
    current_user: dict = Depends(get_current_user)
):
    """Initiate product purchase with optional escrow protection"""
    try:
        user_id = current_user["sub"]
        response = await marketplace_service.purchase_product(user_id, purchase_request)
        return response
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/upload-image", response_model=ImageUploadResponse)
async def upload_product_image(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """Upload product image"""
    try:
        # Validate file type
        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="File must be an image")
        
        # Validate file size (max 5MB)
        file_content = await file.read()
        if len(file_content) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="File size must be less than 5MB")
        
        user_id = current_user["sub"]
        public_url = await marketplace_service.upload_product_image(
            user_id, 
            file.filename or "image.jpg", 
            file_content
        )
        
        return ImageUploadResponse(
            url=public_url,
            public_url=public_url,
            message="Image uploaded successfully"
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/my-products", response_model=ProductListResponse)
async def get_my_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(get_current_user)
):
    """Get current user's products"""
    try:
        user_id = current_user["sub"]
        filters = ProductFilter(seller_id=user_id, is_available=None)  # Show all products
        
        products, total_count = await marketplace_service.list_products(filters, page, page_size)
        
        has_next = (page * page_size) < total_count
        
        return ProductListResponse(
            products=products,
            total_count=total_count,
            page=page,
            page_size=page_size,
            has_next=has_next
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))