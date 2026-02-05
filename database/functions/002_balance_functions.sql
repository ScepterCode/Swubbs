-- Balance management functions for atomic operations

-- Function to create initial balance for new user
CREATE OR REPLACE FUNCTION create_user_balance()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO balances (user_id, amount)
    VALUES (NEW.id, 0);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to create balance when profile is created
CREATE TRIGGER create_balance_on_profile_insert
    AFTER INSERT ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION create_user_balance();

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
        RAISE EXCEPTION 'User balance not found for user_id: %', p_user_id;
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

-- Function to transfer balance between users atomically
CREATE OR REPLACE FUNCTION transfer_balance(
    p_from_user_id UUID,
    p_to_user_id UUID,
    p_amount NUMERIC(15,2),
    p_transaction_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    from_balance NUMERIC(15,2);
    to_balance NUMERIC(15,2);
BEGIN
    -- Validate amount
    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'Transfer amount must be positive: %', p_amount;
    END IF;
    
    -- Lock both balances in consistent order to prevent deadlocks
    IF p_from_user_id < p_to_user_id THEN
        SELECT amount INTO from_balance FROM balances WHERE user_id = p_from_user_id FOR UPDATE;
        SELECT amount INTO to_balance FROM balances WHERE user_id = p_to_user_id FOR UPDATE;
    ELSE
        SELECT amount INTO to_balance FROM balances WHERE user_id = p_to_user_id FOR UPDATE;
        SELECT amount INTO from_balance FROM balances WHERE user_id = p_from_user_id FOR UPDATE;
    END IF;
    
    -- Check if both users exist
    IF from_balance IS NULL THEN
        RAISE EXCEPTION 'Sender balance not found for user_id: %', p_from_user_id;
    END IF;
    
    IF to_balance IS NULL THEN
        RAISE EXCEPTION 'Recipient balance not found for user_id: %', p_to_user_id;
    END IF;
    
    -- Check sufficient balance
    IF from_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient balance. Available: %, Requested: %', from_balance, p_amount;
    END IF;
    
    -- Perform transfer
    UPDATE balances
    SET amount = amount - p_amount,
        updated_at = NOW()
    WHERE user_id = p_from_user_id;
    
    UPDATE balances
    SET amount = amount + p_amount,
        updated_at = NOW()
    WHERE user_id = p_to_user_id;
    
    -- Update transaction status if provided
    IF p_transaction_id IS NOT NULL THEN
        UPDATE transactions
        SET status = 'completed',
            updated_at = NOW()
        WHERE id = p_transaction_id;
    END IF;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to lock balance for escrow
CREATE OR REPLACE FUNCTION lock_balance_for_escrow(
    p_user_id UUID,
    p_amount NUMERIC(15,2),
    p_escrow_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    current_balance NUMERIC(15,2);
BEGIN
    -- Get current balance with lock
    SELECT amount INTO current_balance
    FROM balances
    WHERE user_id = p_user_id
    FOR UPDATE;
    
    -- Check if user exists
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User balance not found for user_id: %', p_user_id;
    END IF;
    
    -- Check sufficient balance
    IF current_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient balance for escrow. Available: %, Required: %', current_balance, p_amount;
    END IF;
    
    -- Deduct amount (it's locked in escrow)
    UPDATE balances
    SET amount = amount - p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to release escrow balance
CREATE OR REPLACE FUNCTION release_escrow_balance(
    p_escrow_id UUID,
    p_pin_hash TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
    escrow_record RECORD;
BEGIN
    -- Get escrow details with lock
    SELECT * INTO escrow_record
    FROM escrows
    WHERE id = p_escrow_id AND status = 'locked'
    FOR UPDATE;
    
    -- Check if escrow exists and is locked
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Escrow not found or not in locked state: %', p_escrow_id;
    END IF;
    
    -- Verify PIN if provided
    IF escrow_record.pin_hash IS NOT NULL AND escrow_record.pin_hash != p_pin_hash THEN
        RAISE EXCEPTION 'Invalid PIN for escrow release';
    END IF;
    
    -- Check if escrow has expired
    IF escrow_record.expires_at IS NOT NULL AND escrow_record.expires_at < NOW() THEN
        -- Return funds to buyer
        UPDATE balances
        SET amount = amount + escrow_record.amount,
            updated_at = NOW()
        WHERE user_id = escrow_record.buyer_id;
        
        -- Update escrow status
        UPDATE escrows
        SET status = 'expired',
            updated_at = NOW()
        WHERE id = p_escrow_id;
        
        RETURN FALSE; -- Indicates escrow expired
    END IF;
    
    -- Release funds to seller
    UPDATE balances
    SET amount = amount + escrow_record.amount,
        updated_at = NOW()
    WHERE user_id = escrow_record.seller_id;
    
    -- Update escrow status
    UPDATE escrows
    SET status = 'released',
        updated_at = NOW()
    WHERE id = p_escrow_id;
    
    -- Update related transaction
    UPDATE transactions
    SET status = 'completed',
        updated_at = NOW()
    WHERE id = escrow_record.transaction_id;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;