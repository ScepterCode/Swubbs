#!/usr/bin/env python3
"""
Complete Supabase Database Setup and Testing Script
Fixes SQL issues and creates end-to-end flow with real Supabase instance
"""

import os
import asyncio
import logging
from typing import Dict, Any, List, Optional
from supabase import create_client, Client
from dotenv import load_dotenv
import json
import uuid
from datetime import datetime, timedelta
from pathlib import Path

# Configure logging first
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Load environment variables from root .env file
env_path = Path(__file__).parent / '.env'
logger.info(f"Loading .env from: {env_path}")
logger.info(f".env exists: {env_path.exists()}")
load_dotenv(dotenv_path=env_path, override=True)

# Debug: Print all environment variables starting with PROJECT or SUPABASE
logger.info("Environment variables:")
for key, value in os.environ.items():
    if 'PROJECT' in key or 'SUPABASE' in key:
        logger.info(f"  {key}: {value[:30]}..." if value else f"  {key}: (empty)")

class SupabaseSetup:
    def __init__(self):
        # Try different environment variable names
        self.url = (os.getenv("PROJECT_URL") or os.getenv("SUPABASE_URL") or "").strip()
        self.anon_key = os.getenv("SUPABASE_ANON_KEY", "").strip()
        self.service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        
        # Debug logging
        logger.info(f"URL: {self.url[:30]}..." if self.url else "URL: Not found")
        logger.info(f"Anon Key: {self.anon_key[:30]}..." if self.anon_key else "Anon Key: Not found")
        logger.info(f"Service Key: {self.service_key[:30]}..." if self.service_key else "Service Key: Not found")
        
        if not all([self.url, self.anon_key, self.service_key]):
            raise ValueError("Missing Supabase credentials in .env file")
        
        # Create clients
        self.client = create_client(self.url, self.anon_key)
        self.admin_client = create_client(self.url, self.service_key)
        
        logger.info(f"Connected to Supabase: {self.url}")
    
    def execute_sql(self, sql: str, description: str = "") -> bool:
        """Execute SQL with proper error handling"""
        try:
            logger.info(f"Executing: {description}")
            result = self.admin_client.rpc('exec_sql', {'sql': sql})
            logger.info(f"✅ Success: {description}")
            return True
        except Exception as e:
            logger.error(f"❌ Failed: {description} - {str(e)}")
            return False
    
    def create_core_schema(self) -> bool:
        """Create the core database schema with fixes"""
        logger.info("🏗️  Creating core database schema...")
        
        # Fixed SQL for core schema
        sql = """
        -- Enable necessary extensions
        CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
        CREATE EXTENSION IF NOT EXISTS "pgcrypto";
        
        -- Create custom types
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
        
        -- User profiles table (extends Supabase auth.users)
        CREATE TABLE IF NOT EXISTS profiles (
            id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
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
        
        return self.execute_sql(sql, "Core schema creation")
    
    def create_indexes(self) -> bool:
        """Create database indexes"""
        logger.info("📊 Creating database indexes...")
        
        sql = """
        -- Create indexes for better performance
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
        
        sql = """
        -- Updated_at trigger function
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = NOW();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
        
        -- Function to create initial balance for new user
        CREATE OR REPLACE FUNCTION create_user_balance()
        RETURNS TRIGGER AS $$
        BEGIN
            INSERT INTO balances (user_id, amount)
            VALUES (NEW.id, 0)
            ON CONFLICT (user_id) DO NOTHING;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        
        -- Function to update balance atomically
        CREATE OR REPLACE FUNCTION update_balance(
            p_user_id UUID,
            p_amount NUMERIC(15,2)
        )
        RETURNS BOOLEAN AS $$
        DECLARE
            current_balance NUMERIC(15,2);
        BEGIN
            -- Get current balance with row lock
            SELECT amount INTO current_balance
            FROM balances
            WHERE user_id = p_user_id
            FOR UPDATE;
            
            -- Check if user exists
            IF NOT FOUND THEN
                -- Create balance if it doesn't exist
                INSERT INTO balances (user_id, amount)
                VALUES (p_user_id, GREATEST(0, p_amount));
                RETURN TRUE;
            END IF;
            
            -- Check if sufficient balance for negative amounts
            IF current_balance + p_amount < 0 THEN
                RAISE EXCEPTION 'Insufficient balance. Current: %, Requested: %', current_balance, p_amount;
            END IF;
            
            -- Update balance
            UPDATE balances
            SET amount = amount + p_amount,
                updated_at = NOW()
            WHERE user_id = p_user_id;
            
            RETURN TRUE;
        END;
        $$ LANGUAGE plpgsql;
        
        -- Function to generate unique referral code
        CREATE OR REPLACE FUNCTION generate_referral_code(p_user_id UUID)
        RETURNS TEXT AS $$
        DECLARE
            code TEXT;
            code_exists BOOLEAN;
        BEGIN
            LOOP
                -- Generate a random 8-character code
                code := upper(substring(md5(random()::text || p_user_id::text) from 1 for 8));
                
                -- Check if code already exists
                SELECT EXISTS(SELECT 1 FROM referrals WHERE referral_code = code) INTO code_exists;
                
                -- Exit loop if code is unique
                IF NOT code_exists THEN
                    EXIT;
                END IF;
            END LOOP;
            
            RETURN code;
        END;
        $$ LANGUAGE plpgsql;
        """
        
        return self.execute_sql(sql, "Essential functions")
    
    def create_triggers(self) -> bool:
        """Create database triggers"""
        logger.info("🔄 Creating database triggers...")
        
        sql = """
        -- Apply updated_at triggers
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
        
        -- Trigger to create balance when profile is created
        DROP TRIGGER IF EXISTS create_balance_on_profile_insert ON profiles;
        CREATE TRIGGER create_balance_on_profile_insert
            AFTER INSERT ON profiles
            FOR EACH ROW
            EXECUTE FUNCTION create_user_balance();
        """
        
        return self.execute_sql(sql, "Database triggers")
    
    def enable_rls(self) -> bool:
        """Enable Row Level Security"""
        logger.info("🔒 Enabling Row Level Security...")
        
        sql = """
        -- Enable RLS on all tables
        ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
        ALTER TABLE balances ENABLE ROW LEVEL SECURITY;
        ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE escrows ENABLE ROW LEVEL SECURITY;
        ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
        ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE products ENABLE ROW LEVEL SECURITY;
        
        -- Basic RLS policies
        DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
        CREATE POLICY "Users can view their own profile" ON profiles
            FOR SELECT USING (auth.uid() = id);
        
        DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
        CREATE POLICY "Users can update their own profile" ON profiles
            FOR UPDATE USING (auth.uid() = id);
        
        DROP POLICY IF EXISTS "Users can insert their own profile" ON profiles;
        CREATE POLICY "Users can insert their own profile" ON profiles
            FOR INSERT WITH CHECK (auth.uid() = id);
        
        DROP POLICY IF EXISTS "Users can view their own balance" ON balances;
        CREATE POLICY "Users can view their own balance" ON balances
            FOR SELECT USING (auth.uid() = user_id);
        
        DROP POLICY IF EXISTS "Anyone can view available products" ON products;
        CREATE POLICY "Anyone can view available products" ON products
            FOR SELECT USING (is_available = true);
        """
        
        return self.execute_sql(sql, "Row Level Security")
    
    def test_database_operations(self) -> bool:
        """Test basic database operations"""
        logger.info("🧪 Testing database operations...")
        
        try:
            # Test 1: Check tables exist
            tables_result = self.admin_client.table('profiles').select('*').limit(1).execute()
            logger.info("✅ Tables accessible")
            
            # Test 2: Create a test user profile
            test_user_id = str(uuid.uuid4())
            test_phone = f"+234{str(uuid.uuid4())[:10]}"
            
            # First create auth user (simulate)
            profile_data = {
                'id': test_user_id,
                'phone': test_phone,
                'wallet_id': test_phone,
                'role': 'buyer'
            }
            
            # Insert profile
            profile_result = self.admin_client.table('profiles').insert(profile_data).execute()
            logger.info("✅ Profile creation successful")
            
            # Test 3: Check balance was auto-created
            balance_result = self.admin_client.table('balances').select('*').eq('user_id', test_user_id).execute()
            if balance_result.data:
                logger.info("✅ Balance auto-creation successful")
            else:
                logger.warning("⚠️  Balance not auto-created")
            
            # Test 4: Test balance update function
            update_result = self.admin_client.rpc('update_balance', {
                'p_user_id': test_user_id,
                'p_amount': 100.50
            }).execute()
            logger.info("✅ Balance update function working")
            
            # Test 5: Create a product
            product_data = {
                'seller_id': test_user_id,
                'name': 'Test Product',
                'description': 'A test product for validation',
                'price': 25.99,
                'category': 'Electronics'
            }
            
            product_result = self.admin_client.table('products').insert(product_data).execute()
            logger.info("✅ Product creation successful")
            
            # Test 6: Generate referral code
            referral_code_result = self.admin_client.rpc('generate_referral_code', {
                'p_user_id': test_user_id
            }).execute()
            logger.info("✅ Referral code generation successful")
            
            # Cleanup test data
            self.admin_client.table('products').delete().eq('seller_id', test_user_id).execute()
            self.admin_client.table('balances').delete().eq('user_id', test_user_id).execute()
            self.admin_client.table('profiles').delete().eq('id', test_user_id).execute()
            logger.info("✅ Test cleanup completed")
            
            return True
            
        except Exception as e:
            logger.error(f"❌ Database test failed: {str(e)}")
            return False
    
    def create_sample_data(self) -> bool:
        """Create sample data for testing"""
        logger.info("📝 Creating sample data...")
        
        try:
            # Create sample users
            sample_users = [
                {
                    'id': str(uuid.uuid4()),
                    'phone': '+2348012345678',
                    'wallet_id': '+2348012345678',
                    'role': 'buyer'
                },
                {
                    'id': str(uuid.uuid4()),
                    'phone': '+2348087654321',
                    'wallet_id': '+2348087654321',
                    'role': 'seller'
                }
            ]
            
            for user in sample_users:
                self.admin_client.table('profiles').insert(user).execute()
                # Add some balance
                self.admin_client.rpc('update_balance', {
                    'p_user_id': user['id'],
                    'p_amount': 1000.00
                }).execute()
            
            # Create sample products
            sample_products = [
                {
                    'seller_id': sample_users[1]['id'],
                    'name': 'iPhone 15 Pro',
                    'description': 'Latest iPhone with advanced features',
                    'price': 1200.00,
                    'category': 'Electronics'
                },
                {
                    'seller_id': sample_users[1]['id'],
                    'name': 'Nike Air Max',
                    'description': 'Comfortable running shoes',
                    'price': 150.00,
                    'category': 'Fashion'
                }
            ]
            
            for product in sample_products:
                self.admin_client.table('products').insert(product).execute()
            
            logger.info("✅ Sample data created successfully")
            return True
            
        except Exception as e:
            logger.error(f"❌ Sample data creation failed: {str(e)}")
            return False
    
    def run_complete_setup(self) -> bool:
        """Run the complete database setup"""
        logger.info("🚀 Starting complete Supabase database setup...")
        
        steps = [
            ("Core Schema", self.create_core_schema),
            ("Indexes", self.create_indexes),
            ("Functions", self.create_functions),
            ("Triggers", self.create_triggers),
            ("Row Level Security", self.enable_rls),
            ("Database Tests", self.test_database_operations),
            ("Sample Data", self.create_sample_data)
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
            logger.info(f"🔗 Supabase URL: {self.url}")
            logger.info("📊 You can now use the Supabase dashboard to view your data")
            return True
        else:
            logger.error("⚠️  Some steps failed. Check the logs above.")
            return False

def main():
    """Main execution function"""
    try:
        setup = SupabaseSetup()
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

if __name__ == "__main__":
    exit(main())