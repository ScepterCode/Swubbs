-- Row Level Security (RLS) policies for Swubs

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrows ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile" ON profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" ON profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- Balances policies
CREATE POLICY "Users can view their own balance" ON balances
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "System can update balances" ON balances
    FOR UPDATE USING (
        -- Allow system operations (service key)
        auth.jwt() ->> 'role' = 'service_role'
        OR
        -- Allow user to view their own balance (read-only for users)
        auth.uid() = user_id
    );

CREATE POLICY "System can insert balances" ON balances
    FOR INSERT WITH CHECK (
        auth.jwt() ->> 'role' = 'service_role'
    );

-- Transactions policies
CREATE POLICY "Users can view their own transactions" ON transactions
    FOR SELECT USING (
        auth.uid() = from_user_id 
        OR auth.uid() = to_user_id
    );

CREATE POLICY "Users can create transactions they send" ON transactions
    FOR INSERT WITH CHECK (
        auth.uid() = from_user_id
        OR auth.jwt() ->> 'role' = 'service_role'
    );

CREATE POLICY "System can update transactions" ON transactions
    FOR UPDATE USING (
        auth.jwt() ->> 'role' = 'service_role'
    );

-- Escrows policies
CREATE POLICY "Users can view escrows they participate in" ON escrows
    FOR SELECT USING (
        auth.uid() = buyer_id 
        OR auth.uid() = seller_id
    );

CREATE POLICY "Buyers can create escrows" ON escrows
    FOR INSERT WITH CHECK (
        auth.uid() = buyer_id
        OR auth.jwt() ->> 'role' = 'service_role'
    );

CREATE POLICY "System can update escrows" ON escrows
    FOR UPDATE USING (
        auth.jwt() ->> 'role' = 'service_role'
    );

-- Referrals policies
CREATE POLICY "Users can view referrals they're involved in" ON referrals
    FOR SELECT USING (
        auth.uid() = referrer_id 
        OR auth.uid() = referred_id
    );

CREATE POLICY "Users can create referrals as referrer" ON referrals
    FOR INSERT WITH CHECK (
        auth.uid() = referrer_id
        OR auth.jwt() ->> 'role' = 'service_role'
    );

-- Commissions policies
CREATE POLICY "Referrers can view their commissions" ON commissions
    FOR SELECT USING (
        auth.uid() = referrer_id
    );

CREATE POLICY "System can insert commissions" ON commissions
    FOR INSERT WITH CHECK (
        auth.jwt() ->> 'role' = 'service_role'
    );

-- Products policies
CREATE POLICY "Anyone can view available products" ON products
    FOR SELECT USING (is_available = true);

CREATE POLICY "Sellers can view their own products" ON products
    FOR SELECT USING (auth.uid() = seller_id);

CREATE POLICY "Sellers can create products" ON products
    FOR INSERT WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Sellers can update their own products" ON products
    FOR UPDATE USING (auth.uid() = seller_id);

CREATE POLICY "Sellers can delete their own products" ON products
    FOR DELETE USING (auth.uid() = seller_id);

-- Create function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND role = 'admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin policies (can override most restrictions)
CREATE POLICY "Admins can view all profiles" ON profiles
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all balances" ON balances
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all transactions" ON transactions
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all escrows" ON escrows
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all referrals" ON referrals
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all commissions" ON commissions
    FOR SELECT USING (is_admin());

CREATE POLICY "Admins can view all products" ON products
    FOR SELECT USING (is_admin());