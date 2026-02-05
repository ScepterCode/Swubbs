from typing import List, Optional, Tuple
from decimal import Decimal
from datetime import datetime
import uuid
import logging
from supabase import Client
from app.core.supabase import get_supabase_client
from app.models.marketplace import (
    Product, ProductCreate, ProductUpdate, ProductFilter, 
    PurchaseRequest, PurchaseResponse
)
from app.services.escrow import EscrowService
from app.services.wallet import WalletService

logger = logging.getLogger(__name__)

class MarketplaceService:
    def __init__(self):
        self.supabase: Client = get_supabase_client()
        self.escrow_service = EscrowService()
        self.wallet_service = WalletService()

    async def create_product(self, seller_id: str, product_data: ProductCreate) -> Product:
        """Create a new product listing"""
        try:
            product_id = str(uuid.uuid4())
            now = datetime.utcnow()
            
            product_dict = {
                "id": product_id,
                "seller_id": seller_id,
                "name": product_data.name,
                "description": product_data.description,
                "price": float(product_data.price),
                "category": product_data.category,
                "sub_brand": product_data.sub_brand,
                "image_urls": product_data.image_urls,
                "is_available": True,
                "created_at": now.isoformat(),
                "updated_at": now.isoformat()
            }
            
            result = self.supabase.table("products").insert(product_dict).execute()
            
            if not result.data:
                raise Exception("Failed to create product")
            
            return Product(**result.data[0])
            
        except Exception as e:
            logger.error(f"Error creating product: {str(e)}")
            raise Exception(f"Failed to create product: {str(e)}")

    async def get_product(self, product_id: str) -> Optional[Product]:
        """Get a product by ID"""
        try:
            result = self.supabase.table("products").select("*").eq("id", product_id).execute()
            
            if not result.data:
                return None
            
            return Product(**result.data[0])
            
        except Exception as e:
            logger.error(f"Error getting product {product_id}: {str(e)}")
            return None

    async def update_product(self, product_id: str, seller_id: str, update_data: ProductUpdate) -> Optional[Product]:
        """Update a product (only by the seller)"""
        try:
            # First verify the seller owns this product
            existing = await self.get_product(product_id)
            if not existing or existing.seller_id != seller_id:
                raise Exception("Product not found or unauthorized")
            
            # Prepare update data
            update_dict = {}
            if update_data.name is not None:
                update_dict["name"] = update_data.name
            if update_data.description is not None:
                update_dict["description"] = update_data.description
            if update_data.price is not None:
                update_dict["price"] = float(update_data.price)
            if update_data.category is not None:
                update_dict["category"] = update_data.category
            if update_data.sub_brand is not None:
                update_dict["sub_brand"] = update_data.sub_brand
            if update_data.image_urls is not None:
                update_dict["image_urls"] = update_data.image_urls
            if update_data.is_available is not None:
                update_dict["is_available"] = update_data.is_available
            
            if not update_dict:
                return existing
            
            update_dict["updated_at"] = datetime.utcnow().isoformat()
            
            result = self.supabase.table("products").update(update_dict).eq("id", product_id).execute()
            
            if not result.data:
                raise Exception("Failed to update product")
            
            return Product(**result.data[0])
            
        except Exception as e:
            logger.error(f"Error updating product {product_id}: {str(e)}")
            raise Exception(f"Failed to update product: {str(e)}")

    async def delete_product(self, product_id: str, seller_id: str) -> bool:
        """Delete a product (only by the seller)"""
        try:
            # First verify the seller owns this product
            existing = await self.get_product(product_id)
            if not existing or existing.seller_id != seller_id:
                raise Exception("Product not found or unauthorized")
            
            result = self.supabase.table("products").delete().eq("id", product_id).execute()
            
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error deleting product {product_id}: {str(e)}")
            raise Exception(f"Failed to delete product: {str(e)}")

    async def list_products(
        self, 
        filters: ProductFilter, 
        page: int = 1, 
        page_size: int = 20
    ) -> Tuple[List[Product], int]:
        """List products with filtering and pagination"""
        try:
            query = self.supabase.table("products").select("*", count="exact")
            
            # Apply filters
            if filters.category:
                query = query.eq("category", filters.category)
            if filters.sub_brand:
                query = query.eq("sub_brand", filters.sub_brand)
            if filters.seller_id:
                query = query.eq("seller_id", filters.seller_id)
            if filters.is_available is not None:
                query = query.eq("is_available", filters.is_available)
            if filters.min_price is not None:
                query = query.gte("price", float(filters.min_price))
            if filters.max_price is not None:
                query = query.lte("price", float(filters.max_price))
            if filters.search:
                # Search in name and description
                query = query.or_(f"name.ilike.%{filters.search}%,description.ilike.%{filters.search}%")
            
            # Apply pagination
            offset = (page - 1) * page_size
            query = query.range(offset, offset + page_size - 1)
            
            # Order by created_at desc
            query = query.order("created_at", desc=True)
            
            result = query.execute()
            
            products = [Product(**item) for item in result.data]
            total_count = result.count if result.count is not None else 0
            
            return products, total_count
            
        except Exception as e:
            logger.error(f"Error listing products: {str(e)}")
            raise Exception(f"Failed to list products: {str(e)}")

    async def search_products(self, search_term: str, page: int = 1, page_size: int = 20) -> Tuple[List[Product], int]:
        """Search products by name and description"""
        filters = ProductFilter(search=search_term, is_available=True)
        return await self.list_products(filters, page, page_size)

    async def get_categories(self) -> List[str]:
        """Get all unique categories"""
        try:
            result = self.supabase.table("products").select("category").execute()
            
            categories = set()
            for item in result.data:
                if item.get("category"):
                    categories.add(item["category"])
            
            return sorted(list(categories))
            
        except Exception as e:
            logger.error(f"Error getting categories: {str(e)}")
            return []

    async def get_sub_brands(self, category: Optional[str] = None) -> List[str]:
        """Get all unique sub-brands, optionally filtered by category"""
        try:
            query = self.supabase.table("products").select("sub_brand")
            
            if category:
                query = query.eq("category", category)
            
            result = query.execute()
            
            sub_brands = set()
            for item in result.data:
                if item.get("sub_brand"):
                    sub_brands.add(item["sub_brand"])
            
            return sorted(list(sub_brands))
            
        except Exception as e:
            logger.error(f"Error getting sub-brands: {str(e)}")
            return []

    async def purchase_product(self, buyer_id: str, purchase_request: PurchaseRequest) -> PurchaseResponse:
        """Initiate product purchase with optional escrow protection"""
        try:
            # Get the product
            product = await self.get_product(purchase_request.product_id)
            if not product:
                raise Exception("Product not found")
            
            if not product.is_available:
                raise Exception("Product is not available")
            
            if product.seller_id == buyer_id:
                raise Exception("Cannot purchase your own product")
            
            # Check buyer balance
            buyer_balance = await self.wallet_service.get_balance(buyer_id)
            if buyer_balance < product.price:
                raise Exception("Insufficient balance")
            
            transaction_id = str(uuid.uuid4())
            escrow_id = None
            
            if purchase_request.use_escrow:
                # Create escrow transaction
                escrow = await self.escrow_service.create_escrow(
                    buyer_id=buyer_id,
                    seller_id=product.seller_id,
                    amount=product.price,
                    expires_in_hours=72,
                    product_id=product.id
                )
                
                if not escrow or not escrow.get("success"):
                    raise Exception(f"Failed to create escrow: {escrow.get('error', 'Unknown error')}")
                
                escrow_id = escrow["escrow_id"]
                
                # Mark product as sold (temporarily)
                await self.update_product(
                    product.id, 
                    product.seller_id, 
                    ProductUpdate(is_available=False)
                )
                
                return PurchaseResponse(
                    transaction_id=transaction_id,
                    escrow_id=escrow_id,
                    product=product,
                    total_amount=product.price,
                    status="escrow_created",
                    message="Purchase initiated with escrow protection. Seller will receive PIN to release funds."
                )
            else:
                # Direct transfer without escrow
                await self.wallet_service.transfer_funds(
                    from_user_id=buyer_id,
                    to_user_id=product.seller_id,
                    amount=product.price,
                    transaction_type="purchase",
                    metadata={
                        "product_id": product.id,
                        "product_name": product.name,
                        "buyer_notes": purchase_request.buyer_notes
                    }
                )
                
                # Mark product as sold
                await self.update_product(
                    product.id, 
                    product.seller_id, 
                    ProductUpdate(is_available=False)
                )
                
                return PurchaseResponse(
                    transaction_id=transaction_id,
                    escrow_id=None,
                    product=product,
                    total_amount=product.price,
                    status="completed",
                    message="Purchase completed successfully. Funds transferred to seller."
                )
                
        except Exception as e:
            logger.error(f"Error purchasing product: {str(e)}")
            raise Exception(f"Failed to purchase product: {str(e)}")

    async def upload_product_image(self, seller_id: str, file_path: str, file_content: bytes) -> str:
        """Upload product image to Supabase Storage"""
        try:
            # Create unique filename
            file_extension = file_path.split('.')[-1] if '.' in file_path else 'jpg'
            unique_filename = f"products/{seller_id}/{uuid.uuid4()}.{file_extension}"
            
            # Upload to Supabase Storage
            result = self.supabase.storage.from_("product-images").upload(
                unique_filename, 
                file_content,
                file_options={"content-type": f"image/{file_extension}"}
            )
            
            if result.get("error"):
                raise Exception(f"Upload failed: {result['error']}")
            
            # Get public URL
            public_url = self.supabase.storage.from_("product-images").get_public_url(unique_filename)
            
            return public_url
            
        except Exception as e:
            logger.error(f"Error uploading image: {str(e)}")
            raise Exception(f"Failed to upload image: {str(e)}")