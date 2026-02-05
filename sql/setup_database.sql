-- Swubs Database Complete Setup Script
-- Execute this script to set up the complete Swubs database
-- 
-- IMPORTANT: Run this in the following order:
-- 1. Migrations (schema)
-- 2. Functions 
-- 3. Policies
--
-- For Supabase: Copy and paste each section into the SQL Editor

-- =============================================================================
-- SECTION 1: MIGRATIONS (Database Schema)
-- =============================================================================

-- Migration 1: Initial Schema
-- Copy content from: sql/migrations/001_initial_schema.sql

-- Migration 2: Crypto Tables  
-- Copy content from: sql/migrations/002_crypto_tables.sql

-- Migration 3: Security Enhancements
-- Copy content from: sql/migrations/003_security_enhancements.sql

-- Migration 4: Notifications Schema
-- Copy content from: sql/migrations/004_notifications_schema.sql

-- =============================================================================
-- SECTION 2: FUNCTIONS (Database Functions and Triggers)
-- =============================================================================

-- Functions 1: Balance Functions
-- Copy content from: sql/functions/002_balance_functions.sql

-- Functions 2: Real-time Triggers
-- Copy content from: sql/functions/004_realtime_triggers.sql

-- Functions 3: Referral Functions
-- Copy content from: sql/functions/005_referral_functions.sql

-- Functions 4: Performance Functions
-- Copy content from: sql/functions/006_performance_functions.sql

-- Functions 5: Advanced Performance
-- Copy content from: sql/functions/007_advanced_performance.sql

-- =============================================================================
-- SECTION 3: SECURITY POLICIES (Row Level Security)
-- =============================================================================

-- Policies: Row Level Security
-- Copy content from: sql/policies/003_row_level_security.sql

-- =============================================================================
-- SECTION 4: SUPABASE REAL-TIME SETUP (Run in Supabase Dashboard)
-- =============================================================================

-- Enable real-time for tables
ALTER PUBLICATION supabase_realtime ADD TABLE balances;
ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE escrows;
ALTER PUBLICATION supabase_realtime ADD TABLE referrals;
ALTER PUBLICATION supabase_realtime ADD TABLE commissions;
ALTER PUBLICATION supabase_realtime ADD TABLE products;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;

-- =============================================================================
-- SECTION 5: INITIAL DATA SETUP (Optional)
-- =============================================================================

-- Create admin user (replace with actual user ID from auth.users)
-- INSERT INTO profiles (id, phone, wallet_id, role) 
-- VALUES ('your-admin-user-id', '+2348000000000', '+2348000000000', 'admin');

-- =============================================================================
-- SECTION 6: MAINTENANCE SETUP (Optional - for production)
-- =============================================================================

-- Set up scheduled maintenance (if pg_cron is available)
-- SELECT cron.schedule('cleanup-audit-logs', '0 2 * * *', 'SELECT cleanup_old_audit_logs(365);');
-- SELECT cron.schedule('cleanup-expired-data', '0 3 * * *', 'SELECT cleanup_expired_data();');
-- SELECT cron.schedule('refresh-user-stats', '0 * * * *', 'SELECT refresh_user_stats();');

-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- Verify tables were created
SELECT table_name, table_type 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Verify functions were created
SELECT routine_name, routine_type 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
ORDER BY routine_name;

-- Verify RLS is enabled
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY tablename;

-- Test basic functionality
-- SELECT 'Database setup completed successfully!' as status;