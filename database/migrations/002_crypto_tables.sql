-- Crypto Integration Tables
-- Migration to add cryptocurrency swap and exchange rate tracking

-- Create crypto-related types
CREATE TYPE crypto_type AS ENUM ('bitcoin', 'ethereum', 'usdt', 'naira', 'swubs');
CREATE TYPE swap_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'cancelled');

-- Cryptocurrency swaps table
CREATE TABLE crypto_swaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) NOT NULL,
    from_currency crypto_type NOT NULL,
    to_currency crypto_type NOT NULL,
    from_amount NUMERIC(20,8) NOT NULL CHECK (from_amount > 0),
    to_amount NUMERIC(20,8) NOT NULL CHECK (to_amount > 0),
    exchange_rate NUMERIC(20,8) NOT NULL CHECK (exchange_rate > 0),
    fee_amount NUMERIC(20,8) DEFAULT 0 CHECK (fee_amount >= 0),
    status swap_status DEFAULT 'pending',
    provider TEXT NOT NULL,
    external_id TEXT, -- ID from external exchange API
    quote_id TEXT,
    transaction_id UUID REFERENCES transactions(id),
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Exchange rates table for historical tracking and caching
CREATE TABLE exchange_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_currency crypto_type NOT NULL,
    to_currency crypto_type NOT NULL,
    rate NUMERIC(20,8) NOT NULL CHECK (rate > 0),
    provider TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for crypto tables
CREATE INDEX idx_crypto_swaps_user_id ON crypto_swaps(user_id);
CREATE INDEX idx_crypto_swaps_status ON crypto_swaps(status);
CREATE INDEX idx_crypto_swaps_from_currency ON crypto_swaps(from_currency);
CREATE INDEX idx_crypto_swaps_to_currency ON crypto_swaps(to_currency);
CREATE INDEX idx_crypto_swaps_created_at ON crypto_swaps(created_at DESC);
CREATE INDEX idx_crypto_swaps_external_id ON crypto_swaps(external_id);
CREATE INDEX idx_crypto_swaps_quote_id ON crypto_swaps(quote_id);

CREATE INDEX idx_exchange_rates_currencies ON exchange_rates(from_currency, to_currency);
CREATE INDEX idx_exchange_rates_timestamp ON exchange_rates(timestamp DESC);
CREATE INDEX idx_exchange_rates_provider ON exchange_rates(provider);

-- Apply updated_at trigger to crypto_swaps
CREATE TRIGGER update_crypto_swaps_updated_at BEFORE UPDATE ON crypto_swaps
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add constraints to prevent same currency swaps
ALTER TABLE crypto_swaps ADD CONSTRAINT check_different_currencies 
    CHECK (from_currency != to_currency);

-- Add constraint to exchange_rates to prevent same currency rates
ALTER TABLE exchange_rates ADD CONSTRAINT check_different_rate_currencies 
    CHECK (from_currency != to_currency);