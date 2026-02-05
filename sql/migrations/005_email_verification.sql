-- Email Verification and Enhanced Authentication Schema
-- Run this after 004_notifications_schema.sql

-- Add email fields to profiles table
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS email TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS first_name TEXT,
ADD COLUMN IF NOT EXISTS last_name TEXT;

-- Create email verification tokens table
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    used_at TIMESTAMPTZ,
    
    -- Constraints
    CONSTRAINT email_verification_tokens_email_check CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$')
);

-- Create indexes for email verification tokens
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_token 
ON email_verification_tokens(token);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id 
ON email_verification_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_email 
ON email_verification_tokens(email);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires_at 
ON email_verification_tokens(expires_at);

-- Update password_reset_tokens table
ALTER TABLE password_reset_tokens 
ADD COLUMN IF NOT EXISTS email TEXT;

-- Create index for password reset by email
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_email 
ON password_reset_tokens(email);

-- Create index for profiles email
CREATE INDEX IF NOT EXISTS idx_profiles_email 
ON profiles(email) WHERE email IS NOT NULL;

-- Function to generate verification token
CREATE OR REPLACE FUNCTION generate_verification_token()
RETURNS TEXT AS $$
BEGIN
    RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql;

-- Function to create email verification token
CREATE OR REPLACE FUNCTION create_email_verification_token(
    p_user_id UUID,
    p_email TEXT
)
RETURNS TEXT AS $$
DECLARE
    v_token TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    -- Generate token
    v_token := generate_verification_token();
    v_expires_at := NOW() + INTERVAL '24 hours';
    
    -- Delete any existing tokens for this user
    DELETE FROM email_verification_tokens 
    WHERE user_id = p_user_id AND used_at IS NULL;
    
    -- Insert new token
    INSERT INTO email_verification_tokens (user_id, email, token, expires_at)
    VALUES (p_user_id, p_email, v_token, v_expires_at);
    
    RETURN v_token;
END;
$$ LANGUAGE plpgsql;

-- Function to verify email token
CREATE OR REPLACE FUNCTION verify_email_token(p_token TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    v_record RECORD;
BEGIN
    -- Get token record
    SELECT * INTO v_record
    FROM email_verification_tokens
    WHERE token = p_token
    AND used_at IS NULL
    AND expires_at > NOW();
    
    -- Check if token exists and is valid
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;
    
    -- Mark token as used
    UPDATE email_verification_tokens
    SET used_at = NOW()
    WHERE id = v_record.id;
    
    -- Update user profile
    UPDATE profiles
    SET email_verified = TRUE,
        email_verified_at = NOW(),
        updated_at = NOW()
    WHERE id = v_record.user_id;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to create password reset token
CREATE OR REPLACE FUNCTION create_password_reset_token(p_email TEXT)
RETURNS TEXT AS $$
DECLARE
    v_token TEXT;
    v_expires_at TIMESTAMPTZ;
    v_user_id UUID;
BEGIN
    -- Check if user exists
    SELECT id INTO v_user_id
    FROM profiles
    WHERE email = p_email;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User with email % not found', p_email;
    END IF;
    
    -- Generate token
    v_token := generate_verification_token();
    v_expires_at := NOW() + INTERVAL '1 hour';
    
    -- Delete any existing tokens for this email
    DELETE FROM password_reset_tokens 
    WHERE email = p_email AND used_at IS NULL;
    
    -- Insert new token
    INSERT INTO password_reset_tokens (user_id, email, token_hash, expires_at)
    VALUES (v_user_id, p_email, v_token, v_expires_at);
    
    RETURN v_token;
END;
$$ LANGUAGE plpgsql;

-- Function to verify password reset token
CREATE OR REPLACE FUNCTION verify_password_reset_token(p_token TEXT)
RETURNS UUID AS $$
DECLARE
    v_record RECORD;
BEGIN
    -- Get token record
    SELECT * INTO v_record
    FROM password_reset_tokens
    WHERE token_hash = p_token
    AND used_at IS NULL
    AND expires_at > NOW();
    
    -- Check if token exists and is valid
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    
    -- Mark token as used
    UPDATE password_reset_tokens
    SET used_at = NOW()
    WHERE id = v_record.id;
    
    RETURN v_record.user_id;
END;
$$ LANGUAGE plpgsql;

-- Function to cleanup expired tokens
CREATE OR REPLACE FUNCTION cleanup_expired_verification_tokens()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
    deleted_count2 INTEGER;
BEGIN
    -- Delete expired email verification tokens (older than 7 days)
    DELETE FROM email_verification_tokens
    WHERE expires_at < NOW() - INTERVAL '7 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Delete expired password reset tokens (older than 7 days)
    DELETE FROM password_reset_tokens
    WHERE expires_at < NOW() - INTERVAL '7 days';
    
    GET DIAGNOSTICS deleted_count2 = ROW_COUNT;
    
    RETURN deleted_count + deleted_count2;
END;
$$ LANGUAGE plpgsql;

-- Enable RLS on new table
ALTER TABLE email_verification_tokens ENABLE ROW LEVEL SECURITY;

-- RLS policies for email verification tokens
CREATE POLICY "Users can view their own verification tokens" 
ON email_verification_tokens
FOR SELECT 
USING (auth.uid()::text = user_id::text);

CREATE POLICY "Service role can manage verification tokens" 
ON email_verification_tokens
FOR ALL 
USING (auth.role() = 'service_role');

-- Grant permissions
GRANT SELECT ON email_verification_tokens TO authenticated;
GRANT ALL ON email_verification_tokens TO service_role;

-- Add comments
COMMENT ON TABLE email_verification_tokens IS 'Stores email verification tokens for user registration';
COMMENT ON FUNCTION create_email_verification_token IS 'Creates a new email verification token for a user';
COMMENT ON FUNCTION verify_email_token IS 'Verifies an email token and marks the user email as verified';
COMMENT ON FUNCTION create_password_reset_token IS 'Creates a password reset token for a user';
COMMENT ON FUNCTION verify_password_reset_token IS 'Verifies a password reset token and returns the user ID';
COMMENT ON FUNCTION cleanup_expired_verification_tokens IS 'Cleans up expired verification and reset tokens';
