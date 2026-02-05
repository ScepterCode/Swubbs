"""
Run email verification migration only
"""

import os
import logging
from dotenv import load_dotenv
import psycopg2
from urllib.parse import urlparse

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Load environment variables - try multiple locations
if os.path.exists('.env'):
    load_dotenv('.env')
elif os.path.exists('../.env'):
    load_dotenv('../.env')
else:
    load_dotenv()  # Try default location

def run_migration():
    """Run the email verification migration"""
    
    # Get database URL - try both DATABASE_URL and SUPABASE_DB_URL
    database_url = os.getenv("DATABASE_URL") or os.getenv("SUPABASE_DB_URL")
    
    # If not found in env, use the known Supabase URL
    if not database_url:
        database_url = "postgresql://postgres:ZsJtJA9@v6YkEnr@db.vznnlprfyivqujxetrgh.supabase.co:5432/postgres"
        logger.info("Using default Supabase database URL")
    if not database_url:
        logger.error("DATABASE_URL not found in environment variables")
        return False
    
    try:
        # Parse the URL
        result = urlparse(database_url)
        
        # Connect to database
        logger.info("Connecting to database...")
        conn = psycopg2.connect(
            host=result.hostname,
            port=result.port,
            database=result.path[1:],
            user=result.username,
            password=result.password
        )
        conn.autocommit = True
        cursor = conn.cursor()
        
        logger.info("✅ Connected successfully!")
        
        # Read migration file
        logger.info("Reading migration file...")
        migration_path = "../sql/migrations/005_email_verification.sql"
        if not os.path.exists(migration_path):
            migration_path = "sql/migrations/005_email_verification.sql"
        
        with open(migration_path, "r") as f:
            migration_sql = f.read()
        
        # Execute migration
        logger.info("Executing email verification migration...")
        cursor.execute(migration_sql)
        
        logger.info("✅ Email verification migration completed successfully!")
        
        # Verify tables and functions
        logger.info("\nVerifying migration...")
        
        # Check if email_verification_tokens table exists
        cursor.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = 'email_verification_tokens'
            );
        """)
        table_exists = cursor.fetchone()[0]
        logger.info(f"  email_verification_tokens table: {'✅ EXISTS' if table_exists else '❌ NOT FOUND'}")
        
        # Check if functions exist
        functions = [
            'generate_verification_token',
            'create_email_verification_token',
            'verify_email_token',
            'create_password_reset_token',
            'verify_password_reset_token',
            'cleanup_expired_verification_tokens'
        ]
        
        for func in functions:
            cursor.execute("""
                SELECT EXISTS (
                    SELECT FROM pg_proc 
                    WHERE proname = %s
                );
            """, (func,))
            func_exists = cursor.fetchone()[0]
            logger.info(f"  {func}(): {'✅ EXISTS' if func_exists else '❌ NOT FOUND'}")
        
        # Check if email column was added to profiles
        cursor.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.columns 
                WHERE table_name = 'profiles' AND column_name = 'email'
            );
        """)
        email_col_exists = cursor.fetchone()[0]
        logger.info(f"  profiles.email column: {'✅ EXISTS' if email_col_exists else '❌ NOT FOUND'}")
        
        cursor.close()
        conn.close()
        
        logger.info("\n🎉 Migration completed successfully!")
        return True
        
    except Exception as e:
        logger.error(f"❌ Migration failed: {str(e)}")
        return False

if __name__ == "__main__":
    success = run_migration()
    exit(0 if success else 1)
