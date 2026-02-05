#!/usr/bin/env python3
"""
Test Database Connection Script
Verifies that the application can connect to and query the Supabase database
"""

import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from app.core.supabase import get_supabase_client
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def test_connection():
    """Test the Supabase connection"""
    try:
        logger.info("Testing Supabase connection...")
        
        # Get Supabase client
        client = get_supabase_client()
        logger.info("✅ Supabase client created successfully")
        
        # Test 1: Query profiles table
        logger.info("\nTest 1: Querying profiles table...")
        result = client.table('profiles').select('*').limit(5).execute()
        logger.info(f"✅ Profiles query successful - Found {len(result.data)} profiles")
        
        # Test 2: Query balances table
        logger.info("\nTest 2: Querying balances table...")
        result = client.table('balances').select('*').limit(5).execute()
        logger.info(f"✅ Balances query successful - Found {len(result.data)} balances")
        
        # Test 3: Query products table
        logger.info("\nTest 3: Querying products table...")
        result = client.table('products').select('*').limit(5).execute()
        logger.info(f"✅ Products query successful - Found {len(result.data)} products")
        
        # Test 4: Query transactions table
        logger.info("\nTest 4: Querying transactions table...")
        result = client.table('transactions').select('*').limit(5).execute()
        logger.info(f"✅ Transactions query successful - Found {len(result.data)} transactions")
        
        logger.info("\n" + "="*50)
        logger.info("🎉 All database connection tests passed!")
        logger.info("="*50)
        logger.info("\nThe application is now connected to the real Supabase database.")
        logger.info("You can start using the application with full database functionality.")
        
        return True
        
    except Exception as e:
        logger.error(f"\n❌ Database connection test failed: {str(e)}")
        logger.error("\nPlease check:")
        logger.error("1. Supabase credentials in backend/.env")
        logger.error("2. Database tables are created")
        logger.error("3. Network connection to Supabase")
        return False

if __name__ == "__main__":
    success = test_connection()
    sys.exit(0 if success else 1)
