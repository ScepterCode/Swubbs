"""
Integration tests for marketplace purchase with escrow protection.

Tests end-to-end marketplace functionality including:
- Product listing and browsing
- Purchase initiation with escrow
- Escrow protection and fund release
- Order tracking and status updates
- Seller-buyer interactions

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5**
"""

import pytest
import asyncio
import os
import sys
from decimal import Decimal
from unittest.mock import patch, MagicMock
from datetime import datetime, timedelta

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from fastapi.testclient import TestClient
from app.main import app


class TestMarketplaceIntegration:
    """Integration tests for marketplace and escrow flows"""
    
    @pytest.fixture
    def client(self):
        """Create test client"""
        return TestClient(app)
    
    @pytest.fixture
    def buyer_headers(self):
        """Mock buyer authentication headers"""
        return {"Authorization": "Bearer buyer-jwt-token"}
    
    @pytest.fixture
    def seller_headers(self):
        """Mock seller authentication headers"""
        return {"Authorization": "Bearer seller-jwt-token"}
    
    @pytest.fixture
    def mock_supabase_marketplace(self):
        """Mock Supabase client for marketplace operations"""
        mock_client = MagicMock()
        
        # Mock buyer authentication
        mock_client.auth.get_user.return_value = MagicMock(
            user=MagicMock(id="buyer-123")
        )
        
        return mock_client
    
    def test_complete_marketplace_purchase_flow(self, client, buyer_headers, seller_headers, mock_supabase_marketplace):
        """Test complete purchase flow from listing to escrow release"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            # Step 1: Seller creates product listing
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                product_data = {
                    "title": "iPhone 13 Pro",
                    "description": "Brand new iPhone 13 Pro, 256GB",
                    "price": 500.00,
                    "category": "electronics",
                    "sub_brand": "apple",
                    "images": ["image1.jpg", "image2.jpg"]
                }
                
                # Mock product creation
                mock_supabase_marketplace.table.return_value.insert.return_value.execute.return_value = MagicMock(
                    data=[{
                        "id": "product-123",
                        "seller_id": "seller-456",
                        "title": "iPhone 13 Pro",
                        "price": Decimal("500.00"),
                        "status": "available",
                        "created_at": "2024-01-01T12:00:00Z"
                    }],
                    error=None
                )
                
                listing_response = client.post("/marketplace/products", json=product_data, headers=seller_headers)
                assert listing_response.status_code == 201
                product_id = listing_response.json()["id"]
            
            # Step 2: Buyer browses and finds product
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock product search/browse
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                    data=[{
                        "id": product_id,
                        "title": "iPhone 13 Pro",
                        "price": Decimal("500.00"),
                        "seller_id": "seller-456",
                        "status": "available"
                    }],
                    error=None
                )
                
                browse_response = client.get("/marketplace/products", headers=buyer_headers)
                assert browse_response.status_code == 200
                products = browse_response.json()["products"]
                assert len(products) > 0
                assert products[0]["id"] == product_id
            
            # Step 3: Buyer initiates purchase with escrow
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock buyer balance check
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                    data={"amount": Decimal("1000.00")},
                    error=None
                )
                
                # Mock escrow creation
                mock_supabase_marketplace.rpc.return_value.execute.return_value = MagicMock(
                    data=[{
                        "escrow_id": "escrow-123",
                        "pin": "123456",
                        "status": "locked",
                        "expires_at": (datetime.utcnow() + timedelta(hours=72)).isoformat()
                    }],
                    error=None
                )
                
                purchase_data = {
                    "product_id": product_id,
                    "escrow_hours": 72
                }
                
                purchase_response = client.post("/marketplace/purchase", json=purchase_data, headers=buyer_headers)
                assert purchase_response.status_code == 200
                
                purchase_result = purchase_response.json()
                assert "escrow_id" in purchase_result
                assert "pin" in purchase_result
                escrow_id = purchase_result["escrow_id"]
                seller_pin = purchase_result["pin"]
            
            # Step 4: Seller receives order notification and prepares item
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock order lookup
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                    data=[{
                        "id": "order-123",
                        "product_id": product_id,
                        "buyer_id": "buyer-123",
                        "seller_id": "seller-456",
                        "escrow_id": escrow_id,
                        "status": "pending_fulfillment",
                        "amount": Decimal("500.00")
                    }],
                    error=None
                )
                
                orders_response = client.get("/marketplace/orders", headers=seller_headers)
                assert orders_response.status_code == 200
                
                orders = orders_response.json()["orders"]
                assert len(orders) > 0
                assert orders[0]["status"] == "pending_fulfillment"
            
            # Step 5: Buyer receives item and releases escrow
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock escrow release
                mock_supabase_marketplace.rpc.return_value.execute.return_value = MagicMock(
                    data=[{
                        "escrow_id": escrow_id,
                        "status": "released",
                        "released_at": "2024-01-01T15:00:00Z"
                    }],
                    error=None
                )
                
                release_data = {
                    "escrow_id": escrow_id,
                    "pin": seller_pin
                }
                
                release_response = client.post("/escrow/release", json=release_data, headers=buyer_headers)
                assert release_response.status_code == 200
                
                release_result = release_response.json()
                assert release_result["status"] == "released"
            
            # Step 6: Verify order completion and product status update
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock updated order status
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
                    data=[{
                        "id": "order-123",
                        "status": "completed",
                        "completed_at": "2024-01-01T15:00:00Z"
                    }],
                    error=None
                )
                
                final_orders_response = client.get("/marketplace/orders", headers=seller_headers)
                assert final_orders_response.status_code == 200
                
                final_orders = final_orders_response.json()["orders"]
                assert final_orders[0]["status"] == "completed"
    
    def test_purchase_with_insufficient_balance(self, client, buyer_headers, mock_supabase_marketplace):
        """Test purchase fails when buyer has insufficient balance"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock insufficient balance
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                    data={"amount": Decimal("100.00")},
                    error=None
                )
                
                # Mock product lookup
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                    data={
                        "id": "product-123",
                        "price": Decimal("500.00"),
                        "seller_id": "seller-456",
                        "status": "available"
                    },
                    error=None
                )
                
                purchase_data = {
                    "product_id": "product-123"
                }
                
                response = client.post("/marketplace/purchase", json=purchase_data, headers=buyer_headers)
                
                assert response.status_code == 400
                assert "insufficient balance" in response.json()["detail"].lower()
    
    def test_purchase_unavailable_product(self, client, buyer_headers, mock_supabase_marketplace):
        """Test purchase fails for unavailable product"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock product lookup (sold out)
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                    data={
                        "id": "product-123",
                        "price": Decimal("500.00"),
                        "seller_id": "seller-456",
                        "status": "sold"
                    },
                    error=None
                )
                
                purchase_data = {
                    "product_id": "product-123"
                }
                
                response = client.post("/marketplace/purchase", json=purchase_data, headers=buyer_headers)
                
                assert response.status_code == 400
                assert "not available" in response.json()["detail"].lower()
    
    def test_escrow_timeout_and_refund(self, client, buyer_headers, mock_supabase_marketplace):
        """Test escrow timeout triggers automatic refund"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            # Mock expired escrow processing
            expired_time = datetime.utcnow() - timedelta(hours=1)
            
            mock_supabase_marketplace.rpc.return_value.execute.return_value = MagicMock(
                data=[{
                    "escrow_id": "escrow-expired",
                    "buyer_id": "buyer-123",
                    "amount": Decimal("500.00"),
                    "status": "expired",
                    "expired_at": expired_time.isoformat()
                }],
                error=None
            )
            
            # Trigger expired escrow processing (would be done by background job)
            response = client.post("/escrow/process-expired")
            
            assert response.status_code == 200
            expired_escrows = response.json()["processed"]
            assert len(expired_escrows) > 0
            assert expired_escrows[0]["status"] == "expired"
    
    def test_product_search_and_filtering(self, client, buyer_headers, mock_supabase_marketplace):
        """Test product search and category filtering"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock search results
                mock_supabase_marketplace.table.return_value.select.return_value.ilike.return_value.eq.return_value.execute.return_value = MagicMock(
                    data=[
                        {
                            "id": "product-1",
                            "title": "iPhone 13 Pro",
                            "category": "electronics",
                            "sub_brand": "apple",
                            "price": Decimal("500.00")
                        },
                        {
                            "id": "product-2",
                            "title": "iPhone 12",
                            "category": "electronics", 
                            "sub_brand": "apple",
                            "price": Decimal("400.00")
                        }
                    ],
                    error=None
                )
                
                # Test search with query and filters
                search_params = {
                    "q": "iPhone",
                    "category": "electronics",
                    "sub_brand": "apple",
                    "min_price": 300,
                    "max_price": 600
                }
                
                response = client.get("/marketplace/products", params=search_params, headers=buyer_headers)
                
                assert response.status_code == 200
                results = response.json()["products"]
                assert len(results) == 2
                assert all("iPhone" in product["title"] for product in results)
    
    def test_seller_order_management(self, client, seller_headers, mock_supabase_marketplace):
        """Test seller order management and status updates"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock seller orders
                mock_supabase_marketplace.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = MagicMock(
                    data=[
                        {
                            "id": "order-1",
                            "product_id": "product-123",
                            "buyer_id": "buyer-123",
                            "status": "pending_fulfillment",
                            "amount": Decimal("500.00"),
                            "created_at": "2024-01-01T12:00:00Z"
                        },
                        {
                            "id": "order-2",
                            "product_id": "product-456",
                            "buyer_id": "buyer-456",
                            "status": "completed",
                            "amount": Decimal("300.00"),
                            "created_at": "2024-01-02T12:00:00Z"
                        }
                    ],
                    error=None
                )
                
                response = client.get("/marketplace/orders", headers=seller_headers)
                
                assert response.status_code == 200
                orders = response.json()["orders"]
                assert len(orders) == 2
                assert orders[0]["status"] == "pending_fulfillment"
                assert orders[1]["status"] == "completed"
    
    def test_dispute_creation_and_handling(self, client, buyer_headers, mock_supabase_marketplace):
        """Test dispute creation and handling"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "buyer-123", "role": "buyer"}):
                # Mock dispute creation
                mock_supabase_marketplace.table.return_value.update.return_value.eq.return_value.select.return_value.execute.return_value = MagicMock(
                    data=[{
                        "escrow_id": "escrow-123",
                        "status": "disputed",
                        "dispute_reason": "Item not as described",
                        "disputed_at": "2024-01-01T15:00:00Z",
                        "disputed_by": "buyer-123"
                    }],
                    error=None
                )
                
                dispute_data = {
                    "escrow_id": "escrow-123",
                    "reason": "Item not as described",
                    "details": "The item received does not match the description"
                }
                
                response = client.post("/escrow/dispute", json=dispute_data, headers=buyer_headers)
                
                assert response.status_code == 200
                dispute_result = response.json()
                assert dispute_result["status"] == "disputed"
                assert dispute_result["dispute_reason"] == "Item not as described"
    
    def test_product_image_upload_and_storage(self, client, seller_headers, mock_supabase_marketplace):
        """Test product image upload and storage"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock image upload to Supabase Storage
                mock_supabase_marketplace.storage.from_.return_value.upload.return_value = MagicMock(
                    data={"path": "products/product-123/image1.jpg"},
                    error=None
                )
                
                # Mock file upload
                test_image = b"fake-image-data"
                files = {"images": ("test.jpg", test_image, "image/jpeg")}
                
                response = client.post("/marketplace/products/upload-images", files=files, headers=seller_headers)
                
                assert response.status_code == 200
                upload_result = response.json()
                assert "image_urls" in upload_result
                assert len(upload_result["image_urls"]) > 0
    
    def test_marketplace_analytics_and_metrics(self, client, seller_headers, mock_supabase_marketplace):
        """Test marketplace analytics and seller metrics"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock analytics data
                mock_supabase_marketplace.rpc.return_value.execute.return_value = MagicMock(
                    data=[{
                        "total_sales": Decimal("2500.00"),
                        "total_orders": 15,
                        "completed_orders": 12,
                        "average_order_value": Decimal("166.67"),
                        "this_month_sales": Decimal("800.00"),
                        "conversion_rate": 0.24
                    }],
                    error=None
                )
                
                response = client.get("/marketplace/analytics", headers=seller_headers)
                
                assert response.status_code == 200
                analytics = response.json()
                assert analytics["total_sales"] == 2500.00
                assert analytics["total_orders"] == 15
                assert analytics["conversion_rate"] == 0.24
    
    def test_bulk_product_operations(self, client, seller_headers, mock_supabase_marketplace):
        """Test bulk product operations for sellers"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_marketplace):
            with patch('app.core.auth.get_current_user', return_value={"id": "seller-456", "role": "seller"}):
                # Mock bulk update
                mock_supabase_marketplace.table.return_value.update.return_value.in_.return_value.execute.return_value = MagicMock(
                    data=[
                        {"id": "product-1", "status": "unavailable"},
                        {"id": "product-2", "status": "unavailable"}
                    ],
                    error=None
                )
                
                bulk_update_data = {
                    "product_ids": ["product-1", "product-2"],
                    "updates": {"status": "unavailable"}
                }
                
                response = client.patch("/marketplace/products/bulk", json=bulk_update_data, headers=seller_headers)
                
                assert response.status_code == 200
                result = response.json()
                assert result["updated_count"] == 2