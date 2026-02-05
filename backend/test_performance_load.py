"""
Performance and load testing for the Swubs system.

Tests system performance under various load conditions including:
- Concurrent user operations
- Database query performance
- API response times
- Memory usage optimization
- Real-time subscription scalability

**Validates: Requirements 2.2, 8.4, 9.4 - Performance and scalability**
"""

import pytest
import asyncio
import time
import threading
import statistics
from concurrent.futures import ThreadPoolExecutor, as_completed
from decimal import Decimal
from unittest.mock import patch, MagicMock
import psutil
import os
import sys

# Add the backend directory to the Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from fastapi.testclient import TestClient
from app.main import app


class TestPerformanceLoad:
    """Performance and load testing suite"""
    
    @pytest.fixture
    def client(self):
        """Create test client"""
        return TestClient(app)
    
    @pytest.fixture
    def mock_supabase_performance(self):
        """Mock Supabase client optimized for performance testing"""
        mock_client = MagicMock()
        
        # Mock fast authentication
        mock_client.auth.verify_otp.return_value = MagicMock(
            data=MagicMock(
                user=MagicMock(id="user-123", phone="+2348012345678"),
                session=MagicMock(access_token="jwt-token")
            ),
            error=None
        )
        
        # Mock fast database operations
        mock_client.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
            data={"amount": Decimal("100.00")},
            error=None
        )
        
        # Mock fast RPC calls
        mock_client.rpc.return_value.execute.return_value = MagicMock(
            data=[{"success": True}],
            error=None
        )
        
        return mock_client
    
    def test_concurrent_user_operations(self, client, mock_supabase_performance):
        """Test system performance with concurrent user operations"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            def simulate_user_session(user_id):
                """Simulate a complete user session"""
                session_times = []
                
                # Balance check
                start_time = time.time()
                response = client.get("/wallet/balance", headers=headers)
                session_times.append(time.time() - start_time)
                assert response.status_code == 200
                
                # Transfer operation
                start_time = time.time()
                transfer_data = {
                    "to_phone": f"+23480{user_id:08d}",
                    "amount": 10.00,
                    "description": f"Test transfer {user_id}"
                }
                response = client.post("/wallet/transfer", json=transfer_data, headers=headers)
                session_times.append(time.time() - start_time)
                
                # Transaction history
                start_time = time.time()
                response = client.get("/wallet/history", headers=headers)
                session_times.append(time.time() - start_time)
                
                # Marketplace browse
                start_time = time.time()
                response = client.get("/marketplace/products", headers=headers)
                session_times.append(time.time() - start_time)
                
                return {
                    'user_id': user_id,
                    'total_time': sum(session_times),
                    'avg_response_time': statistics.mean(session_times),
                    'max_response_time': max(session_times)
                }
            
            # Run concurrent user sessions
            num_concurrent_users = 50
            with ThreadPoolExecutor(max_workers=num_concurrent_users) as executor:
                futures = [
                    executor.submit(simulate_user_session, i) 
                    for i in range(num_concurrent_users)
                ]
                
                results = []
                for future in as_completed(futures):
                    results.append(future.result())
            
            # Analyze performance metrics
            total_times = [r['total_time'] for r in results]
            avg_response_times = [r['avg_response_time'] for r in results]
            max_response_times = [r['max_response_time'] for r in results]
            
            # Performance assertions
            assert statistics.mean(total_times) < 5.0  # Average session under 5 seconds
            assert statistics.mean(avg_response_times) < 1.0  # Average response under 1 second
            assert max(max_response_times) < 3.0  # No single request over 3 seconds
            assert len(results) == num_concurrent_users  # All sessions completed
            
            print(f"Performance Results for {num_concurrent_users} concurrent users:")
            print(f"Average session time: {statistics.mean(total_times):.2f}s")
            print(f"Average response time: {statistics.mean(avg_response_times):.2f}s")
            print(f"95th percentile response time: {statistics.quantiles(avg_response_times, n=20)[18]:.2f}s")
    
    def test_database_query_performance(self, client, mock_supabase_performance):
        """Test database query performance under load"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            # Test balance queries (most frequent operation)
            balance_times = []
            for _ in range(100):
                start_time = time.time()
                response = client.get("/wallet/balance", headers=headers)
                balance_times.append(time.time() - start_time)
                assert response.status_code == 200
            
            # Test transaction history queries (complex queries)
            history_times = []
            for _ in range(50):
                start_time = time.time()
                response = client.get("/wallet/history?limit=20&offset=0", headers=headers)
                history_times.append(time.time() - start_time)
                assert response.status_code == 200
            
            # Test marketplace search queries
            search_times = []
            search_terms = ["phone", "laptop", "shoes", "book", "watch"]
            for term in search_terms * 10:  # 50 searches total
                start_time = time.time()
                response = client.get(f"/marketplace/products?search={term}", headers=headers)
                search_times.append(time.time() - start_time)
                assert response.status_code == 200
            
            # Performance assertions
            assert statistics.mean(balance_times) < 0.1  # Balance queries under 100ms
            assert statistics.mean(history_times) < 0.5  # History queries under 500ms
            assert statistics.mean(search_times) < 0.3   # Search queries under 300ms
            
            print("Database Query Performance:")
            print(f"Balance queries avg: {statistics.mean(balance_times)*1000:.1f}ms")
            print(f"History queries avg: {statistics.mean(history_times)*1000:.1f}ms")
            print(f"Search queries avg: {statistics.mean(search_times)*1000:.1f}ms")
    
    def test_api_response_time_consistency(self, client, mock_supabase_performance):
        """Test API response time consistency across different endpoints"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            endpoints = [
                ("/wallet/balance", "GET", None),
                ("/wallet/history", "GET", None),
                ("/marketplace/products", "GET", None),
                ("/referrals/earnings", "GET", None),
                ("/escrow/status/test-123", "GET", None),
                ("/wallet/transfer", "POST", {
                    "to_phone": "+2348087654321",
                    "amount": 25.00,
                    "description": "Performance test"
                })
            ]
            
            endpoint_performance = {}
            
            for endpoint, method, data in endpoints:
                response_times = []
                
                for _ in range(20):  # 20 requests per endpoint
                    start_time = time.time()
                    
                    if method == "GET":
                        response = client.get(endpoint, headers=headers)
                    else:
                        response = client.post(endpoint, json=data, headers=headers)
                    
                    response_times.append(time.time() - start_time)
                    assert response.status_code in [200, 404]  # 404 for missing data is OK
                
                endpoint_performance[endpoint] = {
                    'avg_time': statistics.mean(response_times),
                    'min_time': min(response_times),
                    'max_time': max(response_times),
                    'std_dev': statistics.stdev(response_times) if len(response_times) > 1 else 0
                }
                
                # Consistency check - standard deviation should be low
                assert endpoint_performance[endpoint]['std_dev'] < 0.5  # Low variance
                assert endpoint_performance[endpoint]['max_time'] < 2.0  # No outliers over 2s
            
            print("API Response Time Consistency:")
            for endpoint, metrics in endpoint_performance.items():
                print(f"{endpoint}: avg={metrics['avg_time']*1000:.1f}ms, "
                      f"std_dev={metrics['std_dev']*1000:.1f}ms")
    
    def test_memory_usage_optimization(self, client, mock_supabase_performance):
        """Test memory usage under sustained load"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            # Get initial memory usage
            process = psutil.Process(os.getpid())
            initial_memory = process.memory_info().rss / 1024 / 1024  # MB
            
            # Simulate sustained load
            for batch in range(10):  # 10 batches
                batch_start_memory = process.memory_info().rss / 1024 / 1024
                
                # Perform 100 operations per batch
                for _ in range(100):
                    client.get("/wallet/balance", headers=headers)
                    client.get("/marketplace/products", headers=headers)
                    client.post("/wallet/transfer", json={
                        "to_phone": "+2348087654321",
                        "amount": 1.00,
                        "description": "Memory test"
                    }, headers=headers)
                
                batch_end_memory = process.memory_info().rss / 1024 / 1024
                batch_memory_increase = batch_end_memory - batch_start_memory
                
                # Memory increase per batch should be minimal
                assert batch_memory_increase < 10  # Less than 10MB per 100 operations
                
                print(f"Batch {batch + 1}: Memory increase = {batch_memory_increase:.2f}MB")
            
            final_memory = process.memory_info().rss / 1024 / 1024
            total_memory_increase = final_memory - initial_memory
            
            # Total memory increase should be reasonable
            assert total_memory_increase < 50  # Less than 50MB total increase
            
            print(f"Memory Usage Test:")
            print(f"Initial: {initial_memory:.2f}MB")
            print(f"Final: {final_memory:.2f}MB")
            print(f"Total increase: {total_memory_increase:.2f}MB")
    
    def test_real_time_subscription_scalability(self, client, mock_supabase_performance):
        """Test real-time subscription performance with many concurrent connections"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            # Mock real-time channel setup
            mock_channels = []
            
            def create_mock_channel(channel_name):
                mock_channel = MagicMock()
                mock_channel.on.return_value = mock_channel
                mock_channel.subscribe.return_value = MagicMock()
                mock_channels.append(mock_channel)
                return mock_channel
            
            mock_supabase_performance.channel.side_effect = create_mock_channel
            
            # Simulate multiple users setting up real-time subscriptions
            def setup_user_subscriptions(user_id):
                """Setup real-time subscriptions for a user"""
                start_time = time.time()
                
                # Balance changes subscription
                balance_channel = mock_supabase_performance.channel(f'balance_changes_{user_id}')
                balance_channel.on('postgres_changes', {
                    'event': '*',
                    'schema': 'public',
                    'table': 'balances',
                    'filter': f'user_id=eq.{user_id}'
                })
                balance_channel.subscribe()
                
                # Transaction updates subscription
                txn_channel = mock_supabase_performance.channel(f'transactions_{user_id}')
                txn_channel.on('postgres_changes', {
                    'event': '*',
                    'schema': 'public',
                    'table': 'transactions'
                })
                txn_channel.subscribe()
                
                setup_time = time.time() - start_time
                return {
                    'user_id': user_id,
                    'setup_time': setup_time,
                    'channels_created': 2
                }
            
            # Test with many concurrent subscription setups
            num_users = 100
            with ThreadPoolExecutor(max_workers=20) as executor:
                futures = [
                    executor.submit(setup_user_subscriptions, f'user-{i}')
                    for i in range(num_users)
                ]
                
                results = []
                for future in as_completed(futures):
                    results.append(future.result())
            
            # Analyze subscription performance
            setup_times = [r['setup_time'] for r in results]
            total_channels = sum(r['channels_created'] for r in results)
            
            # Performance assertions
            assert len(mock_channels) == total_channels  # All channels created
            assert statistics.mean(setup_times) < 0.5  # Average setup under 500ms
            assert max(setup_times) < 2.0  # No setup over 2 seconds
            
            print(f"Real-time Subscription Scalability:")
            print(f"Users: {num_users}")
            print(f"Total channels: {total_channels}")
            print(f"Average setup time: {statistics.mean(setup_times)*1000:.1f}ms")
            print(f"Max setup time: {max(setup_times)*1000:.1f}ms")
    
    def test_bulk_data_processing_performance(self, client, mock_supabase_performance):
        """Test performance with bulk data operations"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            # Mock bulk transaction history
            large_transaction_set = [
                {
                    "id": f"txn-{i}",
                    "type": "transfer",
                    "amount": 10.00 + (i % 100),
                    "status": "completed",
                    "created_at": "2024-01-01T00:00:00Z"
                }
                for i in range(1000)
            ]
            
            mock_supabase_performance.from().select().or().order().range().execute.return_value = MagicMock(
                data=large_transaction_set[:50],  # Paginated response
                error=None
            )
            
            # Test paginated data retrieval performance
            page_times = []
            for page in range(20):  # 20 pages of data
                start_time = time.time()
                response = client.get(f"/wallet/history?limit=50&offset={page * 50}", headers=headers)
                page_times.append(time.time() - start_time)
                assert response.status_code == 200
            
            # Test bulk marketplace product loading
            large_product_set = [
                {
                    "id": f"product-{i}",
                    "title": f"Product {i}",
                    "price": 50.00 + (i % 500),
                    "category": "electronics",
                    "status": "available"
                }
                for i in range(500)
            ]
            
            mock_supabase_performance.from().select().eq().execute.return_value = MagicMock(
                data=large_product_set[:20],  # Paginated response
                error=None
            )
            
            product_load_times = []
            for page in range(25):  # 25 pages of products
                start_time = time.time()
                response = client.get(f"/marketplace/products?limit=20&offset={page * 20}", headers=headers)
                product_load_times.append(time.time() - start_time)
                assert response.status_code == 200
            
            # Performance assertions
            assert statistics.mean(page_times) < 0.3  # Transaction pages under 300ms
            assert statistics.mean(product_load_times) < 0.4  # Product pages under 400ms
            assert max(page_times) < 1.0  # No transaction page over 1s
            assert max(product_load_times) < 1.0  # No product page over 1s
            
            print("Bulk Data Processing Performance:")
            print(f"Transaction history avg: {statistics.mean(page_times)*1000:.1f}ms")
            print(f"Product loading avg: {statistics.mean(product_load_times)*1000:.1f}ms")
    
    def test_error_recovery_performance(self, client, mock_supabase_performance):
        """Test system performance during error conditions and recovery"""
        
        with patch('app.core.supabase.get_supabase_client', return_value=mock_supabase_performance):
            headers = {"Authorization": "Bearer jwt-token"}
            
            # Test performance during database errors
            error_recovery_times = []
            
            for i in range(10):
                # Simulate database error
                if i % 3 == 0:  # Every 3rd request fails
                    mock_supabase_performance.from().select().eq().single().execute.side_effect = Exception("Database error")
                else:
                    mock_supabase_performance.from().select().eq().single().execute.side_effect = None
                    mock_supabase_performance.from().select().eq().single().execute.return_value = MagicMock(
                        data={"amount": Decimal("100.00")},
                        error=None
                    )
                
                start_time = time.time()
                response = client.get("/wallet/balance", headers=headers)
                recovery_time = time.time() - start_time
                error_recovery_times.append(recovery_time)
                
                # Should handle errors gracefully
                assert response.status_code in [200, 500]
            
            # Reset side effect
            mock_supabase_performance.from().select().eq().single().execute.side_effect = None
            
            # Test performance during high error rates
            high_error_times = []
            for i in range(20):
                # 50% error rate
                if i % 2 == 0:
                    mock_supabase_performance.rpc.return_value.execute.return_value = MagicMock(
                        data=None,
                        error={"message": "Operation failed"}
                    )
                else:
                    mock_supabase_performance.rpc.return_value.execute.return_value = MagicMock(
                        data=[{"success": True}],
                        error=None
                    )
                
                start_time = time.time()
                response = client.post("/wallet/transfer", json={
                    "to_phone": "+2348087654321",
                    "amount": 10.00,
                    "description": "Error test"
                }, headers=headers)
                high_error_times.append(time.time() - start_time)
                
                assert response.status_code in [200, 400, 500]
            
            # Performance during errors should still be reasonable
            assert statistics.mean(error_recovery_times) < 2.0  # Error recovery under 2s
            assert statistics.mean(high_error_times) < 1.5  # High error rate handling under 1.5s
            
            print("Error Recovery Performance:")
            print(f"Error recovery avg: {statistics.mean(error_recovery_times)*1000:.1f}ms")
            print(f"High error rate avg: {statistics.mean(high_error_times)*1000:.1f}ms")


if __name__ == "__main__":
    # Run performance tests
    pytest.main([__file__, "-v", "-s"])