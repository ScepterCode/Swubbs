-- Security enhancements migration
-- Adds audit logging table and updates escrows table for secure PIN storage

-- Create audit logs table for comprehensive security logging
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    user_id UUID REFERENCES auth.users(id),
    session_id TEXT,
    ip_address INET,
    user_agent TEXT,
    resource_id TEXT,
    resource_type TEXT,
    action TEXT NOT NULL,
    details JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ DEFAULT now(),
    request_id TEXT,
    endpoint TEXT,
    method TEXT,
    status_code INTEGER,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes for efficient audit log queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type ON audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_severity ON audit_logs(severity);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ip_address ON audit_logs(ip_address);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

-- Add pin_salt column to escrows table for secure PIN hashing
ALTER TABLE escrows ADD COLUMN IF NOT EXISTS pin_salt TEXT;

-- Create function to log audit events
CREATE OR REPLACE FUNCTION log_audit_event(
    p_event_type TEXT,
    p_severity TEXT,
    p_user_id UUID,
    p_action TEXT,
    p_details JSONB DEFAULT '{}',
    p_resource_id TEXT DEFAULT NULL,
    p_resource_type TEXT DEFAULT NULL,
    p_ip_address INET DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    audit_id UUID;
BEGIN
    INSERT INTO audit_logs (
        event_type,
        severity,
        user_id,
        action,
        details,
        resource_id,
        resource_type,
        ip_address
    ) VALUES (
        p_event_type,
        p_severity,
        p_user_id,
        p_action,
        p_details,
        p_resource_id,
        p_resource_type,
        p_ip_address
    ) RETURNING id INTO audit_id;
    
    RETURN audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to clean up old audit logs (for data retention)
CREATE OR REPLACE FUNCTION cleanup_old_audit_logs(retention_days INTEGER DEFAULT 365)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM audit_logs 
    WHERE created_at < (now() - (retention_days || ' days')::INTERVAL);
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Log the cleanup operation
    PERFORM log_audit_event(
        'audit_cleanup',
        'low',
        NULL,
        'Cleaned up old audit logs',
        jsonb_build_object('deleted_count', deleted_count, 'retention_days', retention_days)
    );
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update balance update function to include audit logging
CREATE OR REPLACE FUNCTION update_user_balance(
    p_user_id UUID,
    p_amount NUMERIC,
    p_transaction_type TEXT DEFAULT 'adjustment',
    p_description TEXT DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    current_balance NUMERIC;
    new_balance NUMERIC;
BEGIN
    -- Get current balance
    SELECT amount INTO current_balance 
    FROM balances 
    WHERE user_id = p_user_id;
    
    IF current_balance IS NULL THEN
        -- Create new balance record
        INSERT INTO balances (user_id, amount) 
        VALUES (p_user_id, GREATEST(0, p_amount));
        new_balance := GREATEST(0, p_amount);
    ELSE
        -- Update existing balance
        new_balance := GREATEST(0, current_balance + p_amount);
        UPDATE balances 
        SET amount = new_balance, updated_at = now() 
        WHERE user_id = p_user_id;
    END IF;
    
    -- Log the balance update
    PERFORM log_audit_event(
        'balance_update',
        'medium',
        p_user_id,
        'Balance updated',
        jsonb_build_object(
            'previous_balance', current_balance,
            'amount_change', p_amount,
            'new_balance', new_balance,
            'transaction_type', p_transaction_type,
            'description', p_description
        ),
        p_user_id::TEXT,
        'balance'
    );
    
    RETURN TRUE;
EXCEPTION
    WHEN OTHERS THEN
        -- Log the error
        PERFORM log_audit_event(
            'balance_update',
            'high',
            p_user_id,
            'Balance update failed',
            jsonb_build_object(
                'error', SQLERRM,
                'amount_change', p_amount,
                'transaction_type', p_transaction_type
            ),
            p_user_id::TEXT,
            'balance'
        );
        RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update escrow creation function to include audit logging
CREATE OR REPLACE FUNCTION create_escrow_with_audit(
    p_transaction_id UUID,
    p_buyer_id UUID,
    p_seller_id UUID,
    p_amount NUMERIC,
    p_pin_hash TEXT,
    p_pin_salt TEXT,
    p_expires_at TIMESTAMPTZ
) RETURNS UUID AS $$
DECLARE
    escrow_id UUID;
BEGIN
    -- Create escrow record
    INSERT INTO escrows (
        transaction_id,
        buyer_id,
        seller_id,
        amount,
        pin_hash,
        pin_salt,
        status,
        expires_at
    ) VALUES (
        p_transaction_id,
        p_buyer_id,
        p_seller_id,
        p_amount,
        p_pin_hash,
        p_pin_salt,
        'locked',
        p_expires_at
    ) RETURNING id INTO escrow_id;
    
    -- Log escrow creation
    PERFORM log_audit_event(
        'escrow_created',
        'medium',
        p_buyer_id,
        'Escrow transaction created',
        jsonb_build_object(
            'escrow_id', escrow_id,
            'transaction_id', p_transaction_id,
            'seller_id', p_seller_id,
            'amount', p_amount,
            'expires_at', p_expires_at
        ),
        escrow_id::TEXT,
        'escrow'
    );
    
    RETURN escrow_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update escrow release function to include audit logging
CREATE OR REPLACE FUNCTION release_escrow_with_audit(
    p_escrow_id UUID,
    p_pin_hash TEXT,
    p_pin_salt TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    escrow_record RECORD;
    pin_valid BOOLEAN := FALSE;
BEGIN
    -- Get escrow details
    SELECT * INTO escrow_record
    FROM escrows
    WHERE id = p_escrow_id AND status = 'locked';
    
    IF NOT FOUND THEN
        -- Log failed attempt
        PERFORM log_audit_event(
            'escrow_release',
            'high',
            NULL,
            'Escrow release failed - not found or not locked',
            jsonb_build_object('escrow_id', p_escrow_id),
            p_escrow_id::TEXT,
            'escrow'
        );
        RETURN FALSE;
    END IF;
    
    -- Check if escrow has expired
    IF escrow_record.expires_at < now() THEN
        -- Update status to expired and return funds to buyer
        UPDATE escrows SET status = 'expired', updated_at = now()
        WHERE id = p_escrow_id;
        
        PERFORM update_user_balance(
            escrow_record.buyer_id,
            escrow_record.amount,
            'escrow_refund',
            'Escrow expired - funds returned'
        );
        
        -- Log expiration
        PERFORM log_audit_event(
            'escrow_expired',
            'medium',
            escrow_record.buyer_id,
            'Escrow expired and funds returned',
            jsonb_build_object(
                'escrow_id', p_escrow_id,
                'amount', escrow_record.amount,
                'expired_at', now()
            ),
            p_escrow_id::TEXT,
            'escrow'
        );
        
        RETURN FALSE;
    END IF;
    
    -- Verify PIN (simplified - in practice, use proper PBKDF2 verification)
    IF escrow_record.pin_hash = p_pin_hash THEN
        pin_valid := TRUE;
    END IF;
    
    IF pin_valid THEN
        -- Release funds to seller
        UPDATE escrows SET status = 'released', updated_at = now()
        WHERE id = p_escrow_id;
        
        PERFORM update_user_balance(
            escrow_record.seller_id,
            escrow_record.amount,
            'escrow_release',
            'Escrow released to seller'
        );
        
        -- Log successful release
        PERFORM log_audit_event(
            'escrow_released',
            'medium',
            escrow_record.seller_id,
            'Escrow successfully released',
            jsonb_build_object(
                'escrow_id', p_escrow_id,
                'buyer_id', escrow_record.buyer_id,
                'amount', escrow_record.amount
            ),
            p_escrow_id::TEXT,
            'escrow'
        );
        
        RETURN TRUE;
    ELSE
        -- Log failed PIN verification
        PERFORM log_audit_event(
            'pin_verification_failure',
            'high',
            escrow_record.seller_id,
            'Invalid PIN for escrow release',
            jsonb_build_object('escrow_id', p_escrow_id),
            p_escrow_id::TEXT,
            'escrow'
        );
        
        RETURN FALSE;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to monitor suspicious activity
CREATE OR REPLACE FUNCTION detect_suspicious_activity()
RETURNS TABLE(user_id UUID, activity_type TEXT, count BIGINT, severity TEXT) AS $$
BEGIN
    -- Multiple failed login attempts
    RETURN QUERY
    SELECT 
        al.user_id,
        'failed_logins'::TEXT as activity_type,
        COUNT(*) as count,
        CASE 
            WHEN COUNT(*) > 10 THEN 'critical'
            WHEN COUNT(*) > 5 THEN 'high'
            ELSE 'medium'
        END::TEXT as severity
    FROM audit_logs al
    WHERE al.event_type = 'login_failure'
        AND al.timestamp > now() - INTERVAL '1 hour'
        AND al.user_id IS NOT NULL
    GROUP BY al.user_id
    HAVING COUNT(*) > 3;
    
    -- Multiple PIN verification failures
    RETURN QUERY
    SELECT 
        al.user_id,
        'failed_pin_verifications'::TEXT as activity_type,
        COUNT(*) as count,
        CASE 
            WHEN COUNT(*) > 5 THEN 'critical'
            WHEN COUNT(*) > 3 THEN 'high'
            ELSE 'medium'
        END::TEXT as severity
    FROM audit_logs al
    WHERE al.event_type = 'pin_verification_failure'
        AND al.timestamp > now() - INTERVAL '1 hour'
        AND al.user_id IS NOT NULL
    GROUP BY al.user_id
    HAVING COUNT(*) > 2;
    
    -- High-value transactions in short time
    RETURN QUERY
    SELECT 
        al.user_id,
        'high_value_transactions'::TEXT as activity_type,
        COUNT(*) as count,
        'high'::TEXT as severity
    FROM audit_logs al
    WHERE al.event_type IN ('transfer_initiated', 'escrow_created')
        AND al.timestamp > now() - INTERVAL '10 minutes'
        AND al.user_id IS NOT NULL
        AND (al.details->>'amount')::NUMERIC > 100000
    GROUP BY al.user_id
    HAVING COUNT(*) > 2;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable Row Level Security on audit_logs table
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for audit logs (only admins and the user themselves can see their logs)
CREATE POLICY audit_logs_policy ON audit_logs
    FOR SELECT
    USING (
        auth.uid() = user_id OR 
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE profiles.id = auth.uid() 
            AND profiles.role = 'admin'
        )
    );

-- Create policy for inserting audit logs (system can insert, users cannot)
CREATE POLICY audit_logs_insert_policy ON audit_logs
    FOR INSERT
    WITH CHECK (false); -- Only system functions can insert

-- Grant necessary permissions
GRANT SELECT ON audit_logs TO authenticated;
GRANT EXECUTE ON FUNCTION log_audit_event TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_old_audit_logs TO service_role;
GRANT EXECUTE ON FUNCTION update_user_balance TO service_role;
GRANT EXECUTE ON FUNCTION create_escrow_with_audit TO service_role;
GRANT EXECUTE ON FUNCTION release_escrow_with_audit TO service_role;
GRANT EXECUTE ON FUNCTION detect_suspicious_activity TO service_role;

-- Create scheduled job to clean up old audit logs (if pg_cron is available)
-- SELECT cron.schedule('cleanup-audit-logs', '0 2 * * *', 'SELECT cleanup_old_audit_logs(365);');

COMMENT ON TABLE audit_logs IS 'Comprehensive audit log for security and compliance tracking';
COMMENT ON FUNCTION log_audit_event IS 'Centralized function for logging audit events';
COMMENT ON FUNCTION cleanup_old_audit_logs IS 'Automated cleanup of old audit logs for data retention';
COMMENT ON FUNCTION detect_suspicious_activity IS 'Automated detection of suspicious user activity patterns';