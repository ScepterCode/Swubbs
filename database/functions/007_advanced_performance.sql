-- Advanced performance optimizations for Swubs database
-- Additional functions and optimizations for production performance

-- Materialized view for user statistics (refreshed periodically)
CREATE MATERIALIZED VIEW IF NOT EXISTS user_stats AS
SELECT 
    p.id as user_id,
    p.phone,
    p.wallet_id,
    COALESCE(b.amount, 0) as current_balance,
    COUNT(DISTINCT t1.id) as total_transactions_sent,
    COUNT(DISTINCT t2.id) as total_transactions_received,
    COALESCE(SUM(CASE WHEN t1.status = 'completed' THEN t1.amount ELSE 0 END), 0) as total_sent,
    COALESCE(SUM(CASE WHEN t2.status = 'completed' THEN t2.amount ELSE 0 END), 0) as total_received,
    COUNT(DISTINCT r.id) as total_referrals,
    COALESCE(SUM(c.amount), 0) as total_commissions,
    p.created_at as user_created_at,
    GREATEST(p.updated_at, b.updated_at) as last_activity
FROM profiles p
LEFT JOIN balances b ON p.id = b.user_id
LEFT JOIN transactions t1 ON p.id = t1.from_user_id
LEFT JOIN transactions t2 ON p.id = t2.to_user_id
LEFT JOIN referrals r ON p.id = r.referrer_id
LEFT JOIN commissions c ON p.id = c.referrer_id
GROUP BY p.id, p.phone, p.wallet_id, b.amount, p.created_at, p.updated_at, b.updated_at;

-- Create unique index on materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_stats_user_id ON user_stats(user_id);

-- Function to refresh user stats (called by cron job)
CREATE OR REPLACE FUNCTION refresh_user_stats()
RETURNS VOID AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY user_stats;
END;
$$ LANGUAGE plpgsql;

-- Optimized function for dashboard data (single query)
CREATE OR REPLACE FUNCTION get_user_dashboard_data(p_user_id UUID)
RETURNS TABLE (
    balance NUMERIC(15,2),
    recent_transactions JSONB,
    pending_escrows INTEGER,
    total_referrals INTEGER,
    this_month_commissions NUMERIC(15,2),
    notification_count INTEGER
) AS $$
DECLARE
    user_balance NUMERIC(15,2);
    recent_txns JSONB;
    pending_count INTEGER;
    referral_count INTEGER;
    commission_amount NUMERIC(15,2);
    notif_count INTEGER;
BEGIN
    -- Get balance
    SELECT COALESCE(amount, 0) INTO user_balance
    FROM balances WHERE user_id = p_user_id;
    
    -- Get recent transactions (last 5)
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', t.id,
            'type', t.type,
            'amount', t.amount,
            'status', t.status,
            'created_at', t.created_at,
            'is_sender', t.from_user_id = p_user_id
        ) ORDER BY t.created_at DESC
    ) INTO recent_txns
    FROM (
        SELECT * FROM transactions 
        WHERE from_user_id = p_user_id OR to_user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 5
    ) t;
    
    -- Get pending escrows count
    SELECT COUNT(*) INTO pending_count
    FROM escrows 
    WHERE (buyer_id = p_user_id OR seller_id = p_user_id) 
        AND status = 'locked';
    
    -- Get referral count
    SELECT COUNT(*) INTO referral_count
    FROM referrals WHERE referrer_id = p_user_id;
    
    -- Get this month's commissions
    SELECT COALESCE(SUM(amount), 0) INTO commission_amount
    FROM commissions 
    WHERE referrer_id = p_user_id 
        AND created_at >= date_trunc('month', CURRENT_DATE);
    
    -- Get notification count (mock for now)
    notif_count := 0;
    
    RETURN QUERY SELECT 
        user_balance,
        COALESCE(recent_txns, '[]'::jsonb),
        pending_count,
        referral_count,
        commission_amount,
        notif_count;
END;
$$ LANGUAGE plpgsql STABLE;

-- Optimized batch balance update function
CREATE OR REPLACE FUNCTION batch_update_balances(
    p_updates JSONB -- Array of {user_id, amount_change}
)
RETURNS BOOLEAN AS $$
DECLARE
    update_record JSONB;
    affected_users UUID[];
BEGIN
    -- Extract user IDs for locking
    SELECT array_agg((value->>'user_id')::UUID) INTO affected_users
    FROM jsonb_array_elements(p_updates);
    
    -- Lock all affected balance rows
    PERFORM 1 FROM balances 
    WHERE user_id = ANY(affected_users)
    FOR UPDATE;
    
    -- Process each update
    FOR update_record IN SELECT value FROM jsonb_array_elements(p_updates)
    LOOP
        -- Update individual balance
        PERFORM update_balance_atomic(
            (update_record->>'user_id')::UUID,
            (update_record->>'amount_change')::NUMERIC(15,2)
        );
    END LOOP;
    
    RETURN TRUE;
EXCEPTION
    WHEN OTHERS THEN
        RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to clean up old data (for maintenance)
CREATE OR REPLACE FUNCTION cleanup_old_data(p_days_old INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER := 0;
BEGIN
    -- Delete old completed transactions (keep for audit)
    -- This is commented out for audit compliance
    -- DELETE FROM transactions 
    -- WHERE status = 'completed' 
    --     AND created_at < NOW() - INTERVAL '1 day' * p_days_old;
    -- GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Clean up expired escrows that are already resolved
    DELETE FROM escrows 
    WHERE status IN ('released', 'expired') 
        AND created_at < NOW() - INTERVAL '1 day' * p_days_old;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create partitioning for transactions table (for large scale)
-- This would be implemented in production for better performance
-- CREATE TABLE transactions_2024 PARTITION OF transactions
-- FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');

-- Optimized indexes for common query patterns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_month 
ON transactions(from_user_id, date_trunc('month', created_at)) 
WHERE from_user_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_commissions_month_referrer 
ON commissions(date_trunc('month', created_at), referrer_id);

-- Partial index for active escrows only
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_escrows_active_user 
ON escrows(buyer_id, seller_id, status) 
WHERE status = 'locked';

-- Grant permissions
GRANT SELECT ON user_stats TO authenticated;
GRANT EXECUTE ON FUNCTION refresh_user_stats TO service_role;
GRANT EXECUTE ON FUNCTION get_user_dashboard_data TO authenticated;
GRANT EXECUTE ON FUNCTION batch_update_balances TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_old_data TO service_role;

-- Create a function to monitor query performance
CREATE OR REPLACE FUNCTION get_slow_queries()
RETURNS TABLE (
    query TEXT,
    calls BIGINT,
    total_time DOUBLE PRECISION,
    mean_time DOUBLE PRECISION,
    max_time DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pg_stat_statements.query,
        pg_stat_statements.calls,
        pg_stat_statements.total_exec_time,
        pg_stat_statements.mean_exec_time,
        pg_stat_statements.max_exec_time
    FROM pg_stat_statements
    WHERE pg_stat_statements.mean_exec_time > 100 -- queries taking more than 100ms on average
    ORDER BY pg_stat_statements.mean_exec_time DESC
    LIMIT 20;
END;
$$ LANGUAGE plpgsql;

-- Grant permission to monitor queries
GRANT EXECUTE ON FUNCTION get_slow_queries TO service_role;