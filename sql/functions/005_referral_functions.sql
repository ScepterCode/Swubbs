-- Referral system functions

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

-- Function to create referral relationship
CREATE OR REPLACE FUNCTION create_referral(
    p_referrer_id UUID,
    p_referred_id UUID,
    p_referral_code TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    referral_id UUID;
    generated_code TEXT;
BEGIN
    -- Prevent self-referral
    IF p_referrer_id = p_referred_id THEN
        RAISE EXCEPTION 'Users cannot refer themselves';
    END IF;
    
    -- Check if referral relationship already exists
    IF EXISTS(SELECT 1 FROM referrals WHERE referrer_id = p_referrer_id AND referred_id = p_referred_id) THEN
        RAISE EXCEPTION 'Referral relationship already exists';
    END IF;
    
    -- Generate code if not provided
    IF p_referral_code IS NULL THEN
        generated_code := generate_referral_code(p_referrer_id);
    ELSE
        generated_code := p_referral_code;
    END IF;
    
    -- Insert referral record
    INSERT INTO referrals (referrer_id, referred_id, referral_code)
    VALUES (p_referrer_id, p_referred_id, generated_code)
    RETURNING id INTO referral_id;
    
    RETURN referral_id;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate and award commission
CREATE OR REPLACE FUNCTION award_commission(
    p_transaction_id UUID,
    p_referred_user_id UUID,
    p_transaction_amount NUMERIC(15,2)
)
RETURNS BOOLEAN AS $$
DECLARE
    referral_record RECORD;
    commission_amount NUMERIC(15,2);
    max_levels INTEGER := 3; -- Maximum referral levels
    current_level INTEGER := 1;
    current_user_id UUID := p_referred_user_id;
BEGIN
    -- Loop through referral chain up to max levels
    WHILE current_level <= max_levels LOOP
        -- Find the referrer for current user
        SELECT * INTO referral_record
        FROM referrals
        WHERE referred_id = current_user_id
        LIMIT 1;
        
        -- Exit if no referrer found
        IF NOT FOUND THEN
            EXIT;
        END IF;
        
        -- Calculate commission based on level
        CASE current_level
            WHEN 1 THEN commission_amount := p_transaction_amount * 0.05; -- 5% for direct referral
            WHEN 2 THEN commission_amount := p_transaction_amount * 0.03; -- 3% for second level
            WHEN 3 THEN commission_amount := p_transaction_amount * 0.02; -- 2% for third level
            ELSE commission_amount := 0;
        END CASE;
        
        -- Skip if commission is too small
        IF commission_amount < 0.01 THEN
            EXIT;
        END IF;
        
        -- Award commission
        INSERT INTO commissions (
            referrer_id,
            referred_id,
            transaction_id,
            amount,
            level
        ) VALUES (
            referral_record.referrer_id,
            p_referred_user_id,
            p_transaction_id,
            commission_amount,
            current_level
        );
        
        -- Add commission to referrer's balance
        PERFORM update_balance(referral_record.referrer_id, commission_amount);
        
        -- Move up the chain
        current_user_id := referral_record.referrer_id;
        current_level := current_level + 1;
    END LOOP;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get referral tree for a user
CREATE OR REPLACE FUNCTION get_referral_tree(p_user_id UUID, p_max_depth INTEGER DEFAULT 3)
RETURNS TABLE (
    level INTEGER,
    referrer_id UUID,
    referred_id UUID,
    referral_code TEXT,
    created_at TIMESTAMPTZ,
    total_commissions NUMERIC(15,2)
) AS $$
BEGIN
    RETURN QUERY
    WITH RECURSIVE referral_tree AS (
        -- Base case: direct referrals
        SELECT 
            1 as level,
            r.referrer_id,
            r.referred_id,
            r.referral_code,
            r.created_at,
            COALESCE(SUM(c.amount), 0) as total_commissions
        FROM referrals r
        LEFT JOIN commissions c ON c.referrer_id = r.referrer_id AND c.referred_id = r.referred_id
        WHERE r.referrer_id = p_user_id
        GROUP BY r.id, r.referrer_id, r.referred_id, r.referral_code, r.created_at
        
        UNION ALL
        
        -- Recursive case: indirect referrals
        SELECT 
            rt.level + 1,
            r.referrer_id,
            r.referred_id,
            r.referral_code,
            r.created_at,
            COALESCE(SUM(c.amount), 0) as total_commissions
        FROM referral_tree rt
        JOIN referrals r ON r.referrer_id = rt.referred_id
        LEFT JOIN commissions c ON c.referrer_id = r.referrer_id AND c.referred_id = r.referred_id
        WHERE rt.level < p_max_depth
        GROUP BY r.id, r.referrer_id, r.referred_id, r.referral_code, r.created_at, rt.level
    )
    SELECT * FROM referral_tree
    ORDER BY level, created_at;
END;
$$ LANGUAGE plpgsql;

-- Function to get referral statistics
CREATE OR REPLACE FUNCTION get_referral_stats(p_user_id UUID)
RETURNS TABLE (
    total_referrals INTEGER,
    direct_referrals INTEGER,
    total_commissions NUMERIC(15,2),
    this_month_commissions NUMERIC(15,2),
    active_referrals INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*)::INTEGER FROM referrals WHERE referrer_id = p_user_id) as total_referrals,
        (SELECT COUNT(*)::INTEGER FROM referrals WHERE referrer_id = p_user_id AND level = 1) as direct_referrals,
        (SELECT COALESCE(SUM(amount), 0) FROM commissions WHERE referrer_id = p_user_id) as total_commissions,
        (SELECT COALESCE(SUM(amount), 0) FROM commissions 
         WHERE referrer_id = p_user_id 
         AND created_at >= date_trunc('month', CURRENT_DATE)) as this_month_commissions,
        (SELECT COUNT(DISTINCT c.referred_id)::INTEGER 
         FROM commissions c 
         WHERE c.referrer_id = p_user_id 
         AND c.created_at >= CURRENT_DATE - INTERVAL '30 days') as active_referrals;
END;
$$ LANGUAGE plpgsql;

-- Function to get user's referral code
CREATE OR REPLACE FUNCTION get_user_referral_code(p_user_id UUID)
RETURNS TEXT AS setup_complete_database.py
BEGIN
    RETURN (
        SELECT referral_code 
        FROM referrals 
        WHERE referrer_id = p_user_id 
        LIMIT 1
    );
END;
setup_complete_database.py LANGUAGE plpgsql;

-- Function to check if referral relationship exists
CREATE OR REPLACE FUNCTION referral_relationship_exists(
    p_referrer_id UUID,
    p_referred_id UUID
)
RETURNS BOOLEAN AS setup_complete_database.py
BEGIN
    RETURN EXISTS(
        SELECT 1 FROM referrals 
        WHERE referrer_id = p_referrer_id 
        AND referred_id = p_referred_id
        AND referrer_id != referred_id  -- Exclude self-referrals for code generation
    );
END;
setup_complete_database.py LANGUAGE plpgsql;

-- Function to create referral code without relationship
CREATE OR REPLACE FUNCTION create_referral_code_only(
    p_user_id UUID,
    p_custom_code TEXT DEFAULT NULL
)
RETURNS TEXT AS setup_complete_database.py
DECLARE
    referral_code TEXT;
    code_exists BOOLEAN;
BEGIN
    -- Check if user already has a code
    SELECT get_user_referral_code(p_user_id) INTO referral_code;
    
    IF referral_code IS NOT NULL THEN
        RETURN referral_code;
    END IF;
    
    -- Generate or validate custom code
    IF p_custom_code IS NOT NULL THEN
        SELECT EXISTS(SELECT 1 FROM referrals WHERE referral_code = upper(p_custom_code)) INTO code_exists;
        IF code_exists THEN
            RAISE EXCEPTION 'Referral code already exists';
        END IF;
        referral_code := upper(p_custom_code);
    ELSE
        referral_code := generate_referral_code(p_user_id);
    END IF;
    
    -- Insert referral code record
    INSERT INTO referrals (referrer_id, referred_id, referral_code, level)
    VALUES (p_user_id, p_user_id, referral_code, 1);
    
    RETURN referral_code;
END;
setup_complete_database.py LANGUAGE plpgsql;

-- Trigger function to update balance when commission is awarded
CREATE OR REPLACE FUNCTION update_balance_on_commission()
RETURNS TRIGGER AS setup_complete_database.py
BEGIN
    -- Update the referrer's balance
    PERFORM update_balance(NEW.referrer_id, NEW.amount);
    
    RETURN NEW;
END;
setup_complete_database.py LANGUAGE plpgsql;

-- Create trigger for automatic balance updates on commission
DROP TRIGGER IF EXISTS commission_balance_update ON commissions;
CREATE TRIGGER commission_balance_update
    AFTER INSERT ON commissions
    FOR EACH ROW
    EXECUTE FUNCTION update_balance_on_commission();