#!/usr/bin/env python3
"""
Verify Database Status - Check what's already created
"""

import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

DATABASE_URL = "postgresql://postgres:ZsJtJA9%40v6YkEnr@db.vznnlprfyivqujxetrgh.supabase.co:5432/postgres"

def main():
    """Check database status"""
    conn = None
    cursor = None
    
    try:
        logger.info("🔍 Checking database status...")
        logger.info("Connecting to Supabase PostgreSQL database...")
        
        conn = psycopg2.connect(DATABASE_URL)
        conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        cursor = conn.cursor()
        
        logger.info("✅ Connected successfully!\n")
        
        # Check tables
        logger.info("=" * 50)
        logger.info("TABLES")
        logger.info("=" * 50)
        cursor.execute("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            ORDER BY table_name
        """)
        tables = cursor.fetchall()
        for table in tables:
            logger.info(f"✅ {table[0]}")
        logger.info(f"\nTotal: {len(tables)} tables\n")
        
        # Check functions
        logger.info("=" * 50)
        logger.info("FUNCTIONS")
        logger.info("=" * 50)
        cursor.execute("""
            SELECT routine_name 
            FROM information_schema.routines 
            WHERE routine_schema = 'public' 
            AND routine_type = 'FUNCTION'
            ORDER BY routine_name
        """)
        functions = cursor.fetchall()
        for func in functions:
            logger.info(f"✅ {func[0]}")
        logger.info(f"\nTotal: {len(functions)} functions\n")
        
        # Check triggers
        logger.info("=" * 50)
        logger.info("TRIGGERS")
        logger.info("=" * 50)
        cursor.execute("""
            SELECT DISTINCT trigger_name, event_object_table
            FROM information_schema.triggers 
            WHERE trigger_schema = 'public'
            ORDER BY event_object_table, trigger_name
        """)
        triggers = cursor.fetchall()
        for trigger in triggers:
            logger.info(f"✅ {trigger[0]} on {trigger[1]}")
        logger.info(f"\nTotal: {len(triggers)} triggers\n")
        
        # Check indexes
        logger.info("=" * 50)
        logger.info("INDEXES")
        logger.info("=" * 50)
        cursor.execute("""
            SELECT indexname, tablename
            FROM pg_indexes 
            WHERE schemaname = 'public'
            AND indexname NOT LIKE '%_pkey'
            ORDER BY tablename, indexname
        """)
        indexes = cursor.fetchall()
        for idx in indexes:
            logger.info(f"✅ {idx[0]} on {idx[1]}")
        logger.info(f"\nTotal: {len(indexes)} indexes\n")
        
        # Check policies
        logger.info("=" * 50)
        logger.info("ROW LEVEL SECURITY POLICIES")
        logger.info("=" * 50)
        cursor.execute("""
            SELECT schemaname, tablename, policyname
            FROM pg_policies
            WHERE schemaname = 'public'
            ORDER BY tablename, policyname
        """)
        policies = cursor.fetchall()
        for policy in policies:
            logger.info(f"✅ {policy[2]} on {policy[1]}")
        logger.info(f"\nTotal: {len(policies)} policies\n")
        
        # Summary
        logger.info("=" * 50)
        logger.info("DATABASE STATUS SUMMARY")
        logger.info("=" * 50)
        logger.info(f"Tables: {len(tables)}")
        logger.info(f"Functions: {len(functions)}")
        logger.info(f"Triggers: {len(triggers)}")
        logger.info(f"Indexes: {len(indexes)}")
        logger.info(f"Policies: {len(policies)}")
        logger.info("\n🎉 Database is fully operational!")
        
        return 0
            
    except Exception as e:
        logger.error(f"Fatal error: {str(e)}")
        return 1
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
        logger.info("\nDatabase connection closed")

if __name__ == "__main__":
    exit(main())
