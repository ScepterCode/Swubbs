#!/usr/bin/env python3
"""
Direct PostgreSQL Database Setup Script
Uses psycopg2 to directly connect to Supabase PostgreSQL database
"""

import os
import logging
import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
from pathlib import Path

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Supabase credentials (from .env file)
# Note: Password contains @ symbol, so we need to URL-encode it
DATABASE_URL = "postgresql://postgres:ZsJtJA9%40v6YkEnr@db.vznnlprfyivqujxetrgh.supabase.co:5432/postgres"

class DatabaseSetup:
    def __init__(self):
        self.conn = None
        self.cursor = None
        
    def connect(self):
        """Connect to the database"""
        try:
            logger.info("Connecting to Supabase PostgreSQL database...")
            self.conn = psycopg2.connect(DATABASE_URL)
            self.conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
            self.cursor = self.conn.cursor()
            logger.info("✅ Connected successfully!")
            return True
        except Exception as e:
            logger.error(f"❌ Connection failed: {str(e)}")
            return False
    
    def execute_sql(self, sql: str, description: str = "") -> bool:
        """Execute SQL with proper error handling"""
        try:
            logger.info(f"Executing: {description}")
            self.cursor.execute(sql)
            logger.info(f"✅ Success: {description}")
            return True
        except Exception as e:
            logger.error(f"❌ Failed: {description}")
            logger.error(f"   Error: {str(e)}")
            return False
    
    def create_core_schema(self) -> bool:
        """Create the core database schema"""
        logger.info("🏗️  Creating core database schema...")
        
        sql = """
        -- Enable necessary extensions
        CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
        CREATE EXTENSION IF NOT EXISTS "pgcrypto";
        """
        
        if not self.execute_sql(sql, "Extensions"):
            return False
        
        # Create types
        types_sql = """
        DO $$ BEGIN
            CREATE TYPE user_role AS ENUM ('buyer', 'seller', 'affiliate', 'admin');
        EXCEPTION
            WHEN duplicate_object THEN null;
        END $$;
        
        DO $$ BEGIN
            CREATE TYPE transaction_type AS ENUM ('transfer', 'purchase', 'commission', 'crypto_swap');
        EXCEPTION
            WHEN duplicate_object THEN null;
        END $$;
        
        DO $$ BEGIN
            CREATE TYPE transaction_status AS ENUM ('pending', 'completed', 'failed', 'cancelled');
        EXCEPTION
            WHEN duplicate_object THEN null;
        END $$;
        
        DO $$ BEGIN
            CREATE TYPE escrow_status AS ENUM ('locked', 'released', 'expired', 'disputed');
        EXCEPTION
            WHEN duplicate_object THEN null;
        END $$;
        """
        
        if not self.execute_sql(types_sql, "Custom types"):
            return False
        
        # Create tables
        tables_sql = """
        -- User profiles table
        CREATE TABLE IF NOT EXISTS profiles (
            id UUID PRIMARY KEY,
            phone TEXT UNIQUE,
            wallet_id TEXT UNIQUE,
            role user_role DEFAULT 'buyer',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        -- User balances table
        CREATE TABLE IF NOT EXISTS balances (
            user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
            amount NUMERIC(15,2) DEFAULT 0 CHECK (amount >= 0),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        -- Transactions table
        CREATE TABLE IF NOT EXISTS transactions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            type transaction_type NOT NULL,
            from_user_id UUID REFERENCES profiles(id),
            to_user_id UUID REFERENCES profiles(id),
            amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
            status transaction_status DEFAULT 'pending',
            metadata JSONB DEFAULT '{}',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        -- Escrow transactions table
        CREATE TABLE IF NOT EXISTS escrows (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
            buyer_id UUID REFERENCES profiles(id) NOT NULL,
            seller_id UUID REFERENCES profiles(id) NOT NULL,
            amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
            pin_hash TEXT,
            pin_salt TEXT,
            status escrow_status DEFAULT 'locked',
            expires_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        -- Referral relationships table
        CREATE TABLE IF NOT EXISTS referrals (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            referrer_id UUID REFERENCES profiles(id) NOT NULL,
            referred_id UUID REFERENCES profiles(id) NOT NULL,
            referral_code TEXT UNIQUE NOT NULL,
            level INTEGER DEFAULT 1 CHECK (level > 0),
            commission_rate NUMERIC(5,4) DEFAULT 0.05 CHECK (commission_rate >= 0 AND commission_rate <= 1),
            created_at TIMESTAMPTZ DEFAULT NOW(),
            UNIQUE(referrer_id, referred_id)
        );
        
        -- Commission earnings table
        CREATE TABLE IF NOT EXISTS commissions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            referrer_id UUID REFERENCES profiles(id) NOT NULL,
            referred_id UUID REFERENCES profiles(id) NOT NULL,
            transaction_id UUID REFERENCES transactions(id) NOT NULL,
            amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
            level INTEGER NOT NULL CHECK (level > 0),
            created_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        -- Products table for marketplace
        CREATE TABLE IF NOT EXISTS products (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            seller_id UUID REFERENCES profiles(id) NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            price NUMERIC(15,2) NOT NULL CHECK (price > 0),
            category TEXT,
            sub_brand TEXT,
            image_urls TEXT[] DEFAULT '{}',
            is_available BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        """
        
        return self.execute_sql(tables_sql, "Core tables")
    
    def create_indexes(self) -> bool:
        """Create database indexes"""
        logger.info("📊 Creating database indexes...")
        
        sql = """
        CREATE INDEX IF NOT EXISTS idx_profiles_phone ON profiles(phone);
        CREATE INDEX IF NOT EXISTS idx_profiles_wallet_id ON profiles(wallet_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_from_user ON transactions(from_user_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_to_user ON transactions(to_user_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
        CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
        CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_escrows_buyer_id ON escrows(buyer_id);
        CREATE INDEX IF NOT EXISTS idx_escrows_seller_id ON escrows(seller_id);
        CREATE INDEX IF NOT EXISTS idx_escrows_status ON escrows(status);
        CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON referrals(referrer_id);
        CREATE INDEX IF NOT EXISTS idx_referrals_referred_id ON referrals(referred_id);
        CREATE INDEX IF NOT EXISTS idx_referrals_code ON referrals(referral_code);
        CREATE INDEX IF NOT EXISTS idx_commissions_referrer_id ON commissions(referrer_id);
        CREATE INDEX IF NOT EXISTS idx_products_seller_id ON products(seller_id);
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
        CREATE INDEX IF NOT EXISTS idx_products_available ON products(is_available);
        """
        
        return self.execute_sql(sql, "Database indexes")
    
    def create_functions(self) -> bool:
        """Create essential database functions"""
        logger.info("⚙️  Creating database functions...")
        
        # Function 1: Updated_at trigger
        sql1 = """
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = NOW();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
        """
        
        if not self.execute_sql(sql1, "update_updated_at_column function"):
            return False
        
        # Function 2: Create user balance
        sql2 = """
        CREATE OR REPLACE FUNCTION create_user_balance()
        RETURNS TRIGGER AS $$
        BEGIN
            INSERT INTO balances (user_id, amount)
            VALUES (NEW.id, 0)
            ON CONFLICT (user_id) DO NOTHING;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
        
        if not self.execute_sql(sql2, "create_user_balance function"):
            return False
        
        # Function 3: Update balance
        sql3 = """
        CREATE OR REPLACE FUNCTION update_balance(
            p_user_id UUID,
            p_amount NUMERIC(15,2)
        )
        RETURNS BOOLEAN AS $$
        DECLARE
            current_balance NUMERIC(15,2);
        BEGIN
            SELECT amount INTO current_balance
            FROM balances
            WHERE user_id = p_user_id
            FOR UPDATE;
            
            IF NOT FOUND THEN
                INSERT INTO balances (user_id, amount)
                VALUES (p_user_id, GREATEST(0, p_amount));
                RETURN TRUE;
            END IF;
            
            IF current_balance + p_amount < 0 THEN
                RAISE EXCEPTION 'Insufficient balance';
            END IF;
            
            UPDATE balances
            SET amount = amount + p_amount,
                updated_at = NOW()
            WHERE user_id = p_user_id;
            
            RETURN TRUE;
        END;
        $$ LANGUAGE plpgsql;
        """
        
        if not self.execute_sql(sql3, "update_balance function"):
            return False
        
        # Function 4: Generate referral code
        sql4 = """
        CREATE OR REPLACE FUNCTION generate_referral_code(p_user_id UUID)
        RETURNS TEXT AS $$
        DECLARE
            code TEXT;
            code_exists BOOLEAN;
        BEGIN
            LOOP
                code := upper(substring(md5(random()::text || p_user_id::text) from 1 for 8));
                SELECT EXISTS(SELECT 1 FROM referrals WHERE referral_code = code) INTO code_exists;
                IF NOT code_exists THEN
                    EXIT;
                END IF;
            END LOOP;
            RETURN code;
        END;
        $$ LANGUAGE plpgsql;
        """
        
        return self.execute_sql(sql4, "generate_referral_code function")
    
    def create_triggers(self) -> bool:
        """Create database triggers"""
        logger.info("🔄 Creating database triggers...")
        
        sql = """
        DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
        CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        
        DROP TRIGGER IF EXISTS update_balances_updated_at ON balances;
        CREATE TRIGGER update_balances_updated_at BEFORE UPDATE ON balances
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        
        DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions;
        CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON transactions
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        
        DROP TRIGGER IF EXISTS update_escrows_updated_at ON escrows;
        CREATE TRIGGER update_escrows_updated_at BEFORE UPDATE ON escrows
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        
        DROP TRIGGER IF EXISTS update_products_updated_at ON products;
        CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        
        DROP TRIGGER IF EXISTS create_balance_on_profile_insert ON profiles;
        CREATE TRIGGER create_balance_on_profile_insert
            AFTER INSERT ON profiles
            FOR EACH ROW
            EXECUTE FUNCTION create_user_balance();
        """
        
        return self.execute_sql(sql, "Database triggers")
    
    def test_database(self) -> bool:
        """Test database operations"""
        logger.info("🧪 Testing database operations...")
        
        try:
            # Test 1: Check tables exist
            self.cursor.execute("""
                SELECT table_name FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name IN ('profiles', 'balances', 'transactions', 'products')
            """)
            tables = self.cursor.fetchall()
            logger.info(f"✅ Found {len(tables)} core tables")
            
            # Test 2: Create test profile
            test_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
            self.cursor.execute("""
                INSERT INTO profiles (id, phone, wallet_id, role)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
            """, (test_id, '+2348012345678', '+2348012345678', 'buyer'))
            logger.info("✅ Profile creation successful")
            
            # Test 3: Check balance auto-creation
            self.cursor.execute("SELECT * FROM balances WHERE user_id = %s", (test_id,))
            balance = self.cursor.fetchone()
            if balance:
                logger.info("✅ Balance auto-creation successful")
            else:
                logger.warning("⚠️  Balance not auto-created")
            
            # Test 4: Test balance update function
            self.cursor.execute("SELECT update_balance(%s, %s)", (test_id, 100.50))
            logger.info("✅ Balance update function working")
            
            # Test 5: Generate referral code
            self.cursor.execute("SELECT generate_referral_code(%s)", (test_id,))
            code = self.cursor.fetchone()[0]
            logger.info(f"✅ Referral code generated: {code}")
            
            # Cleanup
            self.cursor.execute("DELETE FROM balances WHERE user_id = %s", (test_id,))
            self.cursor.execute("DELETE FROM profiles WHERE id = %s", (test_id,))
            logger.info("✅ Test cleanup completed")
            
            return True
            
        except Exception as e:
            logger.error(f"❌ Database test failed: {str(e)}")
            return False
    
    def run_complete_setup(self) -> bool:
        """Run the complete database setup"""
        logger.info("🚀 Starting complete database setup...")
        
        if not self.connect():
            return False
        
        steps = [
            ("Core Schema", self.create_core_schema),
            ("Indexes", self.create_indexes),
            ("Functions", self.create_functions),
            ("Triggers", self.create_triggers),
            ("Database Tests", self.test_database)
        ]
        
        results = []
        for step_name, step_func in steps:
            logger.info(f"\n{'='*50}")
            logger.info(f"Step: {step_name}")
            logger.info(f"{'='*50}")
            
            success = step_func()
            results.append((step_name, success))
            
            if success:
                logger.info(f"✅ {step_name} completed successfully")
            else:
                logger.error(f"❌ {step_name} failed")
        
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
            logger.info("🎉 Database setup completed successfully!")
            return True
        else:
            logger.error("⚠️  Some steps failed. Check the logs above.")
            return False
    
    def close(self):
        """Close database connection"""
        if self.cursor:
            self.cursor.close()
        if self.conn:
            self.conn.close()
        logger.info("Database connection closed")

def main():
    """Main execution function"""
    setup = DatabaseSetup()
    
    try:
        success = setup.run_complete_setup()
        
        if success:
            print("\n🎯 Next Steps:")
            print("1. Visit your Supabase dashboard to view the created tables")
            print("2. Update your backend .env file with the Supabase credentials")
            print("3. Update your frontend .env file with the Supabase credentials")
            print("4. Test the application with the new database")
            
            return 0
        else:
            print("\n❌ Setup failed. Please check the logs and try again.")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error: {str(e)}")
        return 1
    finally:
        setup.close()

if __name__ == "__main__":
    exit(main())
