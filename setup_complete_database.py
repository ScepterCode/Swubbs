#!/usr/bin/env python3
"""
Complete Database Setup Script - Includes all migrations and functions
"""

import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
import logging
import os

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

DATABASE_URL = "postgresql://postgres:ZsJtJA9%40v6YkEnr@db.vznnlprfyivqujxetrgh.supabase.co:5432/postgres"

def execute_sql_file(cursor, filepath, description=""):
    """Execute SQL from a file"""
    try:
        logger.info(f"Executing: {description or filepath}")
        with open(filepath, 'r', encoding='utf-8') as f:
            sql = f.read()
        cursor.execute(sql)
        logger.info(f"✅ Success: {description or filepath}")
        return True
    except Exception as e:
        logger.error(f"❌ Failed: {description or filepath}")
        logger.error(f"   Error: {str(e)}")
        return False

def main():
    """Main setup function"""
    conn = None
    cursor = None
    
    try:
        logger.info("🚀 Starting complete database setup...")
        logger.info("Connecting to Supabase PostgreSQL database...")
        
        conn = psycopg2.connect(DATABASE_URL)
        conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        cursor = conn.cursor()
        
        logger.info("✅ Connected successfully!\n")
        
        # List of SQL files to execute in order
        sql_files = [
            ("sql/migrations/001_initial_schema.sql", "Initial Schema"),
            ("sql/migrations/002_crypto_tables.sql", "Crypto Tables"),
            ("sql/migrations/003_security_enhancements.sql", "Security Enhancements"),
            ("sql/migrations/004_notifications_schema.sql", "Notifications Schema"),
            ("sql/functions/002_balance_functions.sql", "Balance Functions"),
            ("sql/functions/004_realtime_triggers.sql", "Realtime Triggers"),
            ("sql/functions/005_referral_functions.sql", "Referral Functions"),
            ("sql/functions/006_performance_functions.sql", "Performance Functions"),
            ("sql/functions/007_advanced_performance.sql", "Advanced Performance"),
            ("sql/policies/003_row_level_security.sql", "Row Level Security"),
        ]
        
        results = []
        for filepath, description in sql_files:
            if os.path.exists(filepath):
                logger.info(f"\n{'='*50}")
                logger.info(f"Step: {description}")
                logger.info(f"{'='*50}")
                success = execute_sql_file(cursor, filepath, description)
                results.append((description, success))
            else:
                logger.warning(f"⚠️  File not found: {filepath}")
                results.append((description, False))
        
        # Summary
        logger.info(f"\n{'='*50}")
        logger.info("SETUP SUMMARY")
        logger.info(f"{'='*50}")
        
        successful_steps = 0
        for step_name, success in results:
            status = "✅ PASS" if success else "❌ FAIL"
            logger.info(f"{status} {step_name}")
            if success:
                successful_steps += 1
        
        total_steps = len(results)
        logger.info(f"\nCompleted: {successful_steps}/{total_steps} steps")
        
        if successful_steps == total_steps:
            logger.info("🎉 Complete database setup finished successfully!")
            return 0
        else:
            logger.error("⚠️  Some steps failed. Check the logs above.")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error: {str(e)}")
        return 1
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
        logger.info("Database connection closed")

if __name__ == "__main__":
    exit(main())
