-- Real-time triggers and functions for live updates

-- Function to notify balance changes
CREATE OR REPLACE FUNCTION notify_balance_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify on balance updates
    PERFORM pg_notify(
        'balance_changed',
        json_build_object(
            'user_id', NEW.user_id,
            'old_amount', COALESCE(OLD.amount, 0),
            'new_amount', NEW.amount,
            'updated_at', NEW.updated_at
        )::text
    );
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to notify transaction status changes
CREATE OR REPLACE FUNCTION notify_transaction_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify on transaction status changes
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status != NEW.status) THEN
        PERFORM pg_notify(
            'transaction_changed',
            json_build_object(
                'transaction_id', NEW.id,
                'type', NEW.type,
                'from_user_id', NEW.from_user_id,
                'to_user_id', NEW.to_user_id,
                'amount', NEW.amount,
                'old_status', COALESCE(OLD.status, 'new'),
                'new_status', NEW.status,
                'updated_at', NEW.updated_at
            )::text
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to notify escrow status changes
CREATE OR REPLACE FUNCTION notify_escrow_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify on escrow status changes
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status != NEW.status) THEN
        PERFORM pg_notify(
            'escrow_changed',
            json_build_object(
                'escrow_id', NEW.id,
                'buyer_id', NEW.buyer_id,
                'seller_id', NEW.seller_id,
                'amount', NEW.amount,
                'old_status', COALESCE(OLD.status, 'new'),
                'new_status', NEW.status,
                'updated_at', NEW.updated_at
            )::text
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to notify new referrals
CREATE OR REPLACE FUNCTION notify_referral_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify on new referrals
    IF TG_OP = 'INSERT' THEN
        PERFORM pg_notify(
            'referral_added',
            json_build_object(
                'referral_id', NEW.id,
                'referrer_id', NEW.referrer_id,
                'referred_id', NEW.referred_id,
                'referral_code', NEW.referral_code,
                'level', NEW.level,
                'created_at', NEW.created_at
            )::text
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to notify new commissions
CREATE OR REPLACE FUNCTION notify_commission_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify on new commissions
    IF TG_OP = 'INSERT' THEN
        PERFORM pg_notify(
            'commission_earned',
            json_build_object(
                'commission_id', NEW.id,
                'referrer_id', NEW.referrer_id,
                'referred_id', NEW.referred_id,
                'transaction_id', NEW.transaction_id,
                'amount', NEW.amount,
                'level', NEW.level,
                'created_at', NEW.created_at
            )::text
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for real-time notifications
CREATE TRIGGER balance_change_notify
    AFTER INSERT OR UPDATE ON balances
    FOR EACH ROW
    EXECUTE FUNCTION notify_balance_change();

CREATE TRIGGER transaction_change_notify
    AFTER INSERT OR UPDATE ON transactions
    FOR EACH ROW
    EXECUTE FUNCTION notify_transaction_change();

CREATE TRIGGER escrow_change_notify
    AFTER INSERT OR UPDATE ON escrows
    FOR EACH ROW
    EXECUTE FUNCTION notify_escrow_change();

CREATE TRIGGER referral_change_notify
    AFTER INSERT ON referrals
    FOR EACH ROW
    EXECUTE FUNCTION notify_referral_change();

CREATE TRIGGER commission_change_notify
    AFTER INSERT ON commissions
    FOR EACH ROW
    EXECUTE FUNCTION notify_commission_change();

-- Enable real-time for tables (to be run in Supabase dashboard)
-- ALTER PUBLICATION supabase_realtime ADD TABLE balances;
-- ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
-- ALTER PUBLICATION supabase_realtime ADD TABLE escrows;
-- ALTER PUBLICATION supabase_realtime ADD TABLE referrals;
-- ALTER PUBLICATION supabase_realtime ADD TABLE commissions;
-- ALTER PUBLICATION supabase_realtime ADD TABLE products;