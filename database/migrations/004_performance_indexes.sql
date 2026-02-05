-- Performance optimization indexes for Swubs database
-- Migration 004: Additional indexes for query optimization

-- Composite indexes for common query patterns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_type_status 
ON transactions(from_user_id, type, status) WHERE from_user_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_to_user_type_status 
ON transactions(to_user_id, type, status) WHERE to_user_id IS NOT NULL;

-- Index for transaction history queries with pagination
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_created_desc 
ON transactions(from_user_id, created_at DESC) WHERE from_user_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_to_user_created_desc 
ON transactions(to_user_id, created_at DESC) WHERE to_user_id IS NOT NULL;

-- Escrow performance indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_escrows_buyer_status_expires 
ON escrows(buyer_id, status, expires_at) WHERE expires_at IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_escrows_seller_status_created 
ON escrows(seller_id, status, created_at);

-- Referral performance indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_referrals_referrer_created 
ON referrals(referrer_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_commissions_referrer_created 
ON commissions(referrer_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_commissions_transaction_referrer 
ON commissions(transaction_id, referrer_id);

-- Product search and filtering indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_category_available_created 
ON products(category, is_available, created_at DESC) WHERE is_available = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_seller_available_created 
ON products(seller_id, is_available, created_at DESC);

-- Full-text search index for product names and descriptions
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_search 
ON products USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));

-- Partial indexes for active records only
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_escrows_active_expires 
ON escrows(expires_at) WHERE status = 'locked' AND expires_at IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_pending_created 
ON transactions(created_at DESC) WHERE status = 'pending';

-- Balance update optimization
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_balances_amount_updated 
ON balances(amount, updated_at DESC) WHERE amount > 0;

-- Phone lookup optimization (case-insensitive)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_phone_lower 
ON profiles(LOWER(phone)) WHERE phone IS NOT NULL;

-- Analyze tables for query planner optimization
ANALYZE profiles;
ANALYZE balances;
ANALYZE transactions;
ANALYZE escrows;
ANALYZE referrals;
ANALYZE commissions;
ANALYZE products;