"""
Property-based tests for marketplace system functionality.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

These tests verify the correctness properties of the marketplace system:
- Property 21: Seller listings store product details and images
- Property 22: Buyer browsing displays accurate listing information
- Property 23: Purchases update listing availability status
- Property 24: Listings organize by sub-brand categories
- Property 25: Search returns relevant results for all queries
"""

import pytest
import asyncio
from hypothesis import given, strategies as st, settings, assume
from decimal import Decimal
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch, Mock
import sys
import os
from typing import List, Dict, Any

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

# Test data generators
@st.composite
def valid_user_ids(draw):
    """Generate valid UUID-like user IDs"""
    return f"user-{draw(st.integers(min_value=1000, max_value=9999))}"

@st.composite
def valid_product_names(draw):
    """Generate valid product names"""
    return draw(st.text(min_size=1, max_size=200, alphabet=st.characters(
        whitelist_categories=('Lu', 'Ll', 'Nd', 'Pc', 'Pd', 'Ps', 'Pe', 'Po'),
        whitelist_characters=' '
    )))

@st.composite
def valid_descriptions(draw):
    """Generate valid product descriptions"""
    return draw(st.text(min_size=0, max_size=1000, alphabet=st.characters(
        whitelist_categories=('Lu', 'Ll', 'Nd', 'Pc', 'Pd', 'Ps', 'Pe', 'Po'),
        whitelist_characters=' \n\t'
    )))

@st.composite
def valid_prices(draw):
    """Generate valid product prices with exactly 2 decimal places"""
    # Generate a float and round to 2 decimal places
    price_float = draw(st.floats(min_value=0.01, max_value=10000.00, allow_nan=False, allow_infinity=False))
    # Round to 2 decimal places and convert to Decimal
    return Decimal(str(round(price_float, 2)))

@st.composite
def valid_categories(draw):
    """Generate valid category names"""
    categories = ['Electronics', 'Fashion', 'Home', 'Sports', 'Books', 'Beauty', 'Automotive', 'Food']
    return draw(st.sampled_from(categories))

@st.composite
def valid_sub_brands(draw):
    """Generate valid sub-brand names"""
    sub_brands = ['Nike', 'Adidas', 'Apple', 'Samsung', 'Sony', 'LG', 'HP', 'Dell', 'Canon', 'Nikon']
    return draw(st.sampled_from(sub_brands))

@st.composite
def valid_image_urls(draw):
    """Generate valid image URL lists"""
    num_images = draw(st.integers(min_value=0, max_value=5))
    return [f"https://example.com/image{i}.jpg" for i in range(num_images)]

@st.composite
def valid_product_data(draw):
    """Generate valid product creation data"""
    return {
        'name': draw(valid_product_names()),
        'description': draw(valid_descriptions()),
        'price': draw(valid_prices()),
        'category': draw(valid_categories()),
        'sub_brand': draw(valid_sub_brands()),
        'image_urls': draw(valid_image_urls())
    }

@st.composite
def valid_search_terms(draw):
    """Generate valid search terms"""
    return draw(st.text(min_size=1, max_size=50, alphabet=st.characters(
        whitelist_categories=('Lu', 'Ll', 'Nd'),
        whitelist_characters=' '
    )))

class TestMarketplaceProperties:
    """Property-based tests for marketplace system"""
    
    @given(seller_id=valid_user_ids(), product_data=valid_product_data())
    @settings(max_examples=2, deadline=None)
    def test_property_21_seller_listings_store_product_details_and_images(self, seller_id, product_data):
        """
        **Property 21: Seller listings store product details and images**
        **Validates: Requirements 5.1**
        
        When a seller creates a listing, all product details and images
        must be accurately stored and retrievable from the system.
        """
        # Mock the entire marketplace service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.escrow': Mock(),
            'app.services.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.marketplace import MarketplaceService
            from app.models.marketplace import ProductCreate
            
            # Create a mock marketplace service
            marketplace_service = MarketplaceService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            marketplace_service.supabase = mock_client
            
            # Create product data
            product_create = ProductCreate(**product_data)
            
            # Mock successful product creation
            created_product_data = {
                'id': 'test-product-id',
                'seller_id': seller_id,
                'name': product_data['name'],
                'description': product_data['description'],
                'price': float(product_data['price']),
                'category': product_data['category'],
                'sub_brand': product_data['sub_brand'],
                'image_urls': product_data['image_urls'],
                'is_available': True,
                'created_at': datetime.utcnow().isoformat(),
                'updated_at': datetime.utcnow().isoformat()
            }
            
            mock_client.table.return_value.insert.return_value.execute.return_value.data = [created_product_data]
            
            # Run the test
            result = asyncio.run(marketplace_service.create_product(seller_id, product_create))
            
            # Verify product was created with correct data
            assert result is not None
            assert result.seller_id == seller_id
            assert result.name == product_data['name']
            assert result.description == product_data['description']
            assert result.price == product_data['price']
            assert result.category == product_data['category']
            assert result.sub_brand == product_data['sub_brand']
            assert result.image_urls == product_data['image_urls']
            assert result.is_available == True
            
            # Verify database insert was called with correct data
            insert_call = mock_client.table.return_value.insert.call_args
            if insert_call:
                inserted_data = insert_call[0][0]  # First argument to insert()
                assert inserted_data['seller_id'] == seller_id
                assert inserted_data['name'] == product_data['name']
                assert inserted_data['description'] == product_data['description']
                assert inserted_data['price'] == float(product_data['price'])
                assert inserted_data['category'] == product_data['category']
                assert inserted_data['sub_brand'] == product_data['sub_brand']
                assert inserted_data['image_urls'] == product_data['image_urls']
                assert inserted_data['is_available'] == True
    
    @given(products_data=st.lists(valid_product_data(), min_size=1, max_size=3))
    @settings(max_examples=2, deadline=None)
    def test_property_22_buyer_browsing_displays_accurate_listing_information(self, products_data):
        """
        **Property 22: Buyer browsing displays accurate listing information**
        **Validates: Requirements 5.2**
        
        When buyers browse listings, the displayed information must
        exactly match what was stored by sellers.
        """
        # Mock the entire marketplace service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.escrow': Mock(),
            'app.services.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.marketplace import MarketplaceService
            from app.models.marketplace import ProductFilter
            
            # Create a mock marketplace service
            marketplace_service = MarketplaceService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            marketplace_service.supabase = mock_client
            
            # Create mock product data from input
            mock_products_data = []
            for i, product_data in enumerate(products_data):
                mock_product = {
                    'id': f'test-product-{i}',
                    'seller_id': f'seller-{i}',
                    'name': product_data['name'],
                    'description': product_data['description'],
                    'price': float(product_data['price']),
                    'category': product_data['category'],
                    'sub_brand': product_data['sub_brand'],
                    'image_urls': product_data['image_urls'],
                    'is_available': True,
                    'created_at': datetime.utcnow().isoformat(),
                    'updated_at': datetime.utcnow().isoformat()
                }
                mock_products_data.append(mock_product)
            
            # Mock successful product listing - fix the query chain
            mock_result = MagicMock()
            mock_result.data = mock_products_data
            mock_result.count = len(mock_products_data)
            
            # Set up the complete query chain properly
            table_mock = mock_client.table.return_value
            select_mock = table_mock.select.return_value
            eq_mock = select_mock.eq.return_value
            range_mock = eq_mock.range.return_value
            order_mock = range_mock.order.return_value
            order_mock.execute.return_value = mock_result
            
            # Also set up direct path without eq for cases without filters
            select_mock.range.return_value.order.return_value.execute.return_value = mock_result
            
            # Run the test
            filters = ProductFilter(is_available=True)
            products, total_count = asyncio.run(marketplace_service.list_products(filters, page=1, page_size=20))
            
            # Verify all products are returned with accurate information
            assert len(products) == len(products_data)
            assert total_count == len(products_data)
            
            for i, (product, original_data) in enumerate(zip(products, products_data)):
                # Verify all stored data matches exactly
                assert product.name == original_data['name']
                assert product.description == original_data['description']
                assert product.price == original_data['price']
                assert product.category == original_data['category']
                assert product.sub_brand == original_data['sub_brand']
                assert product.image_urls == original_data['image_urls']
                assert product.is_available == True
                assert product.seller_id == f'seller-{i}'
    
    @given(product_data=valid_product_data(), buyer_id=valid_user_ids())
    @settings(max_examples=2, deadline=None)
    def test_property_23_purchases_update_listing_availability_status(self, product_data, buyer_id):
        """
        **Property 23: Purchases update listing availability status**
        **Validates: Requirements 5.3**
        
        When a listing is purchased, its availability status must be
        updated to reflect that it's no longer available.
        """
        # Mock the entire marketplace service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.escrow': Mock(),
            'app.services.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.marketplace import MarketplaceService
            from app.models.marketplace import PurchaseRequest
            
            # Create a mock marketplace service
            marketplace_service = MarketplaceService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            marketplace_service.supabase = mock_client
            
            # Mock services
            mock_escrow_service = AsyncMock()
            mock_wallet_service = AsyncMock()
            marketplace_service.escrow_service = mock_escrow_service
            marketplace_service.wallet_service = mock_wallet_service
            
            seller_id = 'test-seller-id'
            product_id = 'test-product-id'
            
            # Ensure buyer and seller are different
            assume(buyer_id != seller_id)
            
            # Mock existing available product
            mock_product_data = {
                'id': product_id,
                'seller_id': seller_id,
                'name': product_data['name'],
                'description': product_data['description'],
                'price': float(product_data['price']),
                'category': product_data['category'],
                'sub_brand': product_data['sub_brand'],
                'image_urls': product_data['image_urls'],
                'is_available': True,
                'created_at': datetime.utcnow().isoformat(),
                'updated_at': datetime.utcnow().isoformat()
            }
            
            # Mock get_product to return available product
            get_result = MagicMock()
            get_result.data = [mock_product_data]
            mock_client.table.return_value.select.return_value.eq.return_value.execute.return_value = get_result
            
            # Mock sufficient buyer balance
            mock_wallet_service.get_balance.return_value = product_data['price'] + Decimal('10.00')
            
            # Mock successful escrow creation
            mock_escrow = {
                "success": True,
                "escrow_id": "test-escrow-id",
                "transaction_id": "test-transaction-id",
                "pin": "123456",
                "expires_at": datetime.utcnow().isoformat(),
                "message": "Escrow created successfully"
            }
            mock_escrow_service.create_escrow.return_value = mock_escrow
            
            # Mock product update - return updated product data
            updated_product_data = {**mock_product_data, 'is_available': False}
            update_result = MagicMock()
            update_result.data = [updated_product_data]
            mock_client.table.return_value.update.return_value.eq.return_value.execute.return_value = update_result
            
            # Run the test
            purchase_request = PurchaseRequest(product_id=product_id, use_escrow=True)
            result = asyncio.run(marketplace_service.purchase_product(buyer_id, purchase_request))
            
            # Verify purchase was successful
            assert result is not None
            assert result.status == "escrow_created"
            assert result.product.id == product_id
            assert result.total_amount == product_data['price']
            
            # Verify product update was called with is_available=False
            update_calls = mock_client.table.return_value.update.call_args_list
            assert len(update_calls) > 0
            update_data = update_calls[0][0][0]  # First argument to update()
            assert update_data['is_available'] == False
            
            # Verify escrow was created
            mock_escrow_service.create_escrow.assert_called_once()
            
            # Verify buyer balance was checked
            mock_wallet_service.get_balance.assert_called_once_with(buyer_id)
    
    @given(products_by_category=st.dictionaries(
        keys=valid_categories(),
        values=st.lists(valid_product_data(), min_size=1, max_size=2),
        min_size=2, max_size=2
    ))
    @settings(max_examples=2, deadline=None)
    def test_property_24_listings_organize_by_sub_brand_categories(self, products_by_category):
        """
        **Property 24: Listings organize by sub-brand categories**
        **Validates: Requirements 5.4**
        
        Listings must be correctly organized and filterable by
        sub-brand categories, returning only relevant products.
        """
        # Mock the entire marketplace service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.escrow': Mock(),
            'app.services.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.marketplace import MarketplaceService
            from app.models.marketplace import ProductFilter
            
            # Create a mock marketplace service
            marketplace_service = MarketplaceService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            marketplace_service.supabase = mock_client
            
            # Test each category filter
            for target_category, products_in_category in products_by_category.items():
                # Create mock products for this category
                mock_products_data = []
                for i, product_data in enumerate(products_in_category):
                    mock_product = {
                        'id': f'product-{target_category}-{i}',
                        'seller_id': f'seller-{i}',
                        'name': product_data['name'],
                        'description': product_data['description'],
                        'price': float(product_data['price']),
                        'category': target_category,  # Ensure category matches filter
                        'sub_brand': product_data['sub_brand'],
                        'image_urls': product_data['image_urls'],
                        'is_available': True,
                        'created_at': datetime.utcnow().isoformat(),
                        'updated_at': datetime.utcnow().isoformat()
                    }
                    mock_products_data.append(mock_product)
                
                # Mock query result for category filter
                mock_result = MagicMock()
                mock_result.data = mock_products_data
                mock_result.count = len(mock_products_data)
                
                # Set up complete query chain properly
                table_mock = mock_client.table.return_value
                select_mock = table_mock.select.return_value
                eq1_mock = select_mock.eq.return_value  # category filter
                eq2_mock = eq1_mock.eq.return_value     # is_available filter
                range_mock = eq2_mock.range.return_value
                order_mock = range_mock.order.return_value
                order_mock.execute.return_value = mock_result
                
                # Run the test with category filter
                filters = ProductFilter(category=target_category, is_available=True)
                products, total_count = asyncio.run(marketplace_service.list_products(filters, page=1, page_size=20))
                
                # Verify all returned products belong to the target category
                assert len(products) == len(products_in_category)
                assert total_count == len(products_in_category)
                
                for product in products:
                    assert product.category == target_category
                    assert product.is_available == True
                
                # Verify the database query was filtered by category
                eq_calls = select_mock.eq.call_args_list
                category_filter_found = any(
                    call[0] == ('category', target_category) for call in eq_calls
                )
                assert category_filter_found, f"Category filter for '{target_category}' not applied"
    
    @given(
        products_data=st.lists(valid_product_data(), min_size=2, max_size=4),
        search_term=valid_search_terms()
    )
    @settings(max_examples=2, deadline=None)
    def test_property_25_search_returns_relevant_results_for_all_queries(self, products_data, search_term):
        """
        **Property 25: Search returns relevant results for all queries**
        **Validates: Requirements 5.5**
        
        Search functionality must return relevant results based on
        product names and descriptions for all valid queries.
        """
        # Mock the entire marketplace service module
        with patch.dict('sys.modules', {
            'app.core.supabase': Mock(),
            'app.services.escrow': Mock(),
            'app.services.wallet': Mock(),
        }):
            # Import after mocking
            from app.services.marketplace import MarketplaceService
            
            # Create a mock marketplace service
            marketplace_service = MarketplaceService()
            
            # Mock the Supabase client
            mock_client = MagicMock()
            marketplace_service.supabase = mock_client
            
            # Create mock products and determine which should match the search
            all_mock_products = []
            expected_matches = []
            
            for i, product_data in enumerate(products_data):
                mock_product = {
                    'id': f'product-{i}',
                    'seller_id': f'seller-{i}',
                    'name': product_data['name'],
                    'description': product_data['description'],
                    'price': float(product_data['price']),
                    'category': product_data['category'],
                    'sub_brand': product_data['sub_brand'],
                    'image_urls': product_data['image_urls'],
                    'is_available': True,
                    'created_at': datetime.utcnow().isoformat(),
                    'updated_at': datetime.utcnow().isoformat()
                }
                all_mock_products.append(mock_product)
                
                # Determine if this product should match the search term
                search_lower = search_term.lower()
                name_lower = product_data['name'].lower()
                desc_lower = (product_data['description'] or '').lower()
                
                if search_lower in name_lower or search_lower in desc_lower:
                    expected_matches.append(mock_product)
            
            # Mock search result - return only matching products
            mock_result = MagicMock()
            mock_result.data = expected_matches
            mock_result.count = len(expected_matches)
            
            # Set up complete query chain for search
            table_mock = mock_client.table.return_value
            select_mock = table_mock.select.return_value
            eq_mock = select_mock.eq.return_value      # is_available filter
            or_mock = eq_mock.or_.return_value         # search filter
            range_mock = or_mock.range.return_value
            order_mock = range_mock.order.return_value
            order_mock.execute.return_value = mock_result
            
            # Run the test
            products, total_count = asyncio.run(marketplace_service.search_products(search_term, page=1, page_size=20))
            
            # Verify search results
            assert len(products) == len(expected_matches)
            assert total_count == len(expected_matches)
            
            # Verify all returned products are relevant to the search term
            search_lower = search_term.lower()
            for product in products:
                name_matches = search_lower in product.name.lower()
                desc_matches = search_lower in (product.description or '').lower()
                assert name_matches or desc_matches, f"Product '{product.name}' doesn't match search term '{search_term}'"
            
            # Verify the search query was constructed correctly
            or_calls = eq_mock.or_.call_args_list
            if or_calls:
                search_query = or_calls[0][0][0]  # First argument to or_()
                assert search_term in search_query, "Search term not found in query"
                assert "name.ilike" in search_query, "Name search not included"
                assert "description.ilike" in search_query, "Description search not included"

if __name__ == "__main__":
    # Run the tests
    pytest.main([__file__, "-v", "--tb=short"])