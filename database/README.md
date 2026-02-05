# Swubs Database Schema

This directory contains the complete database schema for the Swubs application, designed to work with Supabase PostgreSQL.

## Setup Instructions

### 1. Create Supabase Project
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Create a new project
3. Wait for the project to be fully provisioned

### 2. Run Migrations
Execute the SQL files in order in the Supabase SQL Editor:

1. **001_initial_schema.sql** - Core tables and types
2. **002_balance_functions.sql** - Balance management functions
3. **003_row_level_security.sql** - Security policies
4. **004_realtime_triggers.sql** - Real-time notifications
5. **005_referral_functions.sql** - Referral system functions

### 3. Enable Real-time
In the Supabase Dashboard, go to Database > Replication and add these tables to the publication:
- balances
- transactions
- escrows
- referrals
- commissions
- products

### 4. Configure Environment Variables
Copy the following from your Supabase project settings:
- Project URL
- Anon key (for frontend)
- Service key (for backend)

## Database Schema Overview

### Core Tables

#### profiles
- Extends Supabase auth.users
- Stores user profile information
- Links to wallet_id (same as phone number)

#### balances
- Stores user token balances
- Atomic operations via functions
- Real-time updates enabled

#### transactions
- All financial transactions
- Supports transfers, purchases, commissions, crypto swaps
- Status tracking and metadata

#### escrows
- Secure transaction protection
- PIN-based release mechanism
- Automatic expiration handling

#### referrals
- Multi-level referral relationships
- Unique referral codes
- Commission rate configuration

#### commissions
- Referral earnings tracking
- Multi-level commission structure
- Automatic calculation and distribution

#### products
- Marketplace product listings
- Category and sub-brand organization
- Image storage via Supabase Storage

### Key Features

#### Atomic Operations
- Balance transfers are atomic and safe
- Escrow locking/releasing prevents double-spending
- Referral commission calculation is automatic

#### Real-time Updates
- Balance changes broadcast immediately
- Transaction status updates in real-time
- Escrow status changes notify both parties
- New referrals and commissions trigger notifications

#### Security
- Row Level Security (RLS) on all tables
- Users can only access their own data
- Admin role for system operations
- Service role for backend operations

#### Performance
- Optimized indexes for common queries
- Efficient referral tree traversal
- Pagination-ready transaction history

## Functions Reference

### Balance Functions
- `update_balance(user_id, amount)` - Atomic balance update
- `transfer_balance(from_id, to_id, amount)` - Safe P2P transfer
- `lock_balance_for_escrow(user_id, amount, escrow_id)` - Escrow locking
- `release_escrow_balance(escrow_id, pin_hash)` - Escrow release

### Referral Functions
- `generate_referral_code(user_id)` - Unique code generation
- `create_referral(referrer_id, referred_id)` - Create referral link
- `award_commission(transaction_id, user_id, amount)` - Multi-level commission
- `get_referral_tree(user_id, max_depth)` - Referral hierarchy
- `get_referral_stats(user_id)` - Referral performance metrics

## Testing

After setup, you can test the schema with:

```sql
-- Create test user profile
INSERT INTO profiles (id, phone, wallet_id) 
VALUES ('550e8400-e29b-41d4-a716-446655440000', '+2348012345678', '+2348012345678');

-- Check balance was created automatically
SELECT * FROM balances WHERE user_id = '550e8400-e29b-41d4-a716-446655440000';

-- Test balance update
SELECT update_balance('550e8400-e29b-41d4-a716-446655440000', 100.00);
```

## Maintenance

### Regular Tasks
- Monitor transaction volume and performance
- Clean up expired escrows
- Archive old transaction data
- Update referral commission rates as needed

### Monitoring Queries
```sql
-- Active escrows
SELECT COUNT(*) FROM escrows WHERE status = 'locked';

-- Daily transaction volume
SELECT DATE(created_at), COUNT(*), SUM(amount) 
FROM transactions 
WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY DATE(created_at);

-- Top referrers
SELECT referrer_id, COUNT(*) as referral_count, SUM(amount) as total_commissions
FROM commissions 
GROUP BY referrer_id 
ORDER BY total_commissions DESC 
LIMIT 10;
```