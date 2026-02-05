-- Performance-optimized functions for Swubs database
-- Functions to reduce query complexity and improve performance

-- Function to get user transaction history with pagination
CREATE OR REPLACE FUNCTION get_user_transactions(
    p_user_id UUID,
    p_limit INTEGER DEFAULT 20,
    p_offset INTEGER DEFAULT 0,
    p_transaction_type transaction_type DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    type transaction_type,
    from_user_id UUID,
    to_user_id UUID,
    amount NUMERIC(15,2),
    status transaction_status,
    metadata JSONB,
    created_at TIMESTAMPTZ,
    is_sender BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.type,
        t.from_user_id,
        t.to_user_id,
        t.amount,
        t.status,
        t.metadata,
        t.created_at,
        (t.from_user_id = p_user_id) as is_sender
    FROM transactions t
    WHERE (t.from_user_id = p_user_id OR t.to_user_id = p_user_id)
        AND (p_transaction_type IS NULL OR t.type = p_transaction_type)
    ORDER BY t.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to get referral earnings summary
CREATE OR REPLACE FUNCTION get_referral_earnings_summary(p_referrer_id UUID)
RETURNS TABLE (
    total_earnings NUMERIC(15,2),
    total_referrals INTEGER,
    this_month_earnings NUMERIC(15,2),
    this_month_referrals INTEGER,
    commission_levels JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(SUM(c.amount), 0) as total_earnings,
        COUNT(DISTINCT c.referred_id)::INTEGER as total_referrals,
        COALESCE(SUM(CASE WHEN c.created_at >= date_trunc('month', CURRENT_DATE) THEN c.amount ELSE 0 END), 0) as this_month_earnings,
        COUNT(DISTINCT CASE WHEN c.created_at >= date_trunc('month', CURRENT_DATE) THEN c.referred_id END)::INTEGER as this_month_referrals,
        jsonb_object_agg(c.level::text, level_data.earnings) as commission_levels
    FROM commissions c
    LEFT JOIN (
        SELECT 
            level,
            SUM(amount) as earnings
        FROM commissions 
        WHERE referrer_id = p_referrer_id
        GROUP BY level
    ) level_data ON c.level = level_data.level
    WHERE c.referrer_id = p_referrer_id
    GROUP BY p_referrer_id;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to search products with full-text search
CREATE OR REPLACE FUNCTION search_products(
    p_search_term TEXT DEFAULT NULL,
    p_category TEXT DEFAULT NULL,
    p_seller_id UUID DEFAULT NULL,
    p_limit INTEGER DEFAULT 20,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    id UUID,
    seller_id UUID,
    name TEXT,
    description TEXT,
    price NUMERIC(15,2),
    category TEXT,
    sub_brand TEXT,
    image_urls TEXT[],
    created_at TIMESTAMPTZ,
    search_rank REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p.id,
        p.seller_id,
        p.name,
        p.description,
        p.price,
        p.category,
        p.sub_brand,
        p.image_urls,
        p.created_at,
        CASE 
            WHEN p_search_term IS NOT NULL THEN 
                ts_rank(to_tsvector('english', p.name || ' ' || COALESCE(p.description, '')), 
                        plainto_tsquery('english', p_search_term))
            ELSE 0.0
        END as search_rank
    FROM products p
    WHERE p.is_available = true
        AND (p_search_term IS NULL OR 
             to_tsvector('english', p.name || ' ' || COALESCE(p.description, '')) @@ plainto_tsquery('english', p_search_term))
        AND (p_category IS NULL OR p.category = p_category)
        AND (p_seller_id IS NULL OR p.seller_id = p_seller_id)
    ORDER BY 
        CASE WHEN p_search_term IS NOT NULL THEN search_rank END DESC,
        p.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to get active escrows with timeout check
CREATE OR REPLACE FUNCTION get_active_escrows_with_timeout()
RETURNS TABLE (
    id UUID,
    buyer_id UUID,
    seller_id UUID,
    amount NUMERIC(15,2),
    expires_at TIMESTAMPTZ,
    is_expired BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        e.id,
        e.buyer_id,
        e.seller_id,
        e.amount,
        e.expires_at,
        (e.expires_at < NOW()) as is_expired
    FROM escrows e
    WHERE e.status = 'locked'
        AND e.expires_at IS NOT NULL
    ORDER BY e.expires_at ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to update balance atomically with transaction logging
CREATE OR REPLACE FUNCTION update_balance_atomic(
    p_user_id UUID,
    p_amount_change NUMERIC(15,2),
    p_transaction_id UUID DEFAULT NULL,
    p_description TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    current_balance NUMERIC(15,2);
    new_balance NUMERIC(15,2);
BEGIN
    -- Lock the balance row for update
    SELECT amount INTO current_balance
    FROM balances
    WHERE user_id = p_user_id
    FOR UPDATE;
    
    -- Calculate new balance
    new_balance := COALESCE(current_balance, 0) + p_amount_change;
    
    -- Check for negative balance
    IF new_balance < 0 THEN
        RAISE EXCEPTION 'Insufficient balance. Current: %, Change: %', current_balance, p_amount_change;
    END IF;
    
    -- Update or insert balance
    INSERT INTO balances (user_id, amount, updated_at)
    VALUES (p_user_id, new_balance, NOW())
    ON CONFLICT (user_id)
    DO UPDATE SET 
        amount = new_balance,
        updated_at = NOW();
    
    RETURN TRUE;
EXCEPTION
    WHEN OTHERS THEN
        RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Create indexes on the functions for better performance
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_function_user_transactions 
ON transactions(from_user_id, to_user_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_function_referral_earnings 
ON commissions(referrer_id, created_at, level);

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_user_transactions TO authenticated;
GRANT EXECUTE ON FUNCTION get_referral_earnings_summary TO authenticated;
GRANT EXECUTE ON FUNCTION search_products TO authenticated;
GRANT EXECUTE ON FUNCTION get_active_escrows_with_timeout TO authenticated;
GRANT EXECUTE ON FUNCTION update_balance_atomic TO authenticated;