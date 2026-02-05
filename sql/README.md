# Swubs Database SQL Scripts

This folder contains all SQL scripts for the Swubs application database. The scripts are organized into migrations, functions, and policies for better maintainability.

## 📁 Folder Structure

```
sql/
├── migrations/          # Database schema migrations
├── functions/          # Database functions and triggers
├── policies/           # Row Level Security policies
└── README.md          # This file
```

## 🗄️ Database Schema Overview

The Swubs database is built on PostgreSQL with Supabase and includes:

- **User Management**: Profiles, authentication, settings
- **Financial System**: Balances, transactions, escrow
- **Marketplace**: Products, categories, orders
- **Referral System**: Multi-level referrals and commissions
- **Cryptocurrency**: Swaps, exchange rates, external integrations
- **Security**: Audit logs, session management, RLS policies
- **Real-time**: Triggers for live updates
- **Performance**: Optimized functions and indexes

## 📋 Migration Files

### 1. Initial Schema (`001_initial_schema.sql`)
**Purpose**: Creates the core database structure
**Tables Created**:
- `profiles` - User profiles extending Supabase auth
- `balances` - User wallet balances
- `transactions` - All financial transactions
- `escrows` - Secure transaction escrows
- `referrals` - Referral relationships
- `commissions` - Referral earnings
- `products` - Marketplace products

**Custom Types**:
- `user_role` - buyer, seller, affiliate, admin
- `transaction_type` - transfer, purchase, commission, crypto_swap
- `transaction_status` - pending, completed, failed, cancelled
- `escrow_status` - locked, released, expired, disputed

**Key Features**:
- UUID primary keys
- Comprehensive indexes
- Updated_at triggers
- Data validation constraints

### 2. Crypto Tables (`002_crypto_tables.sql`)
**Purpose**: Adds cryptocurrency functionality
**Tables Created**:
- `crypto_swaps` - Cryptocurrency swap transactions
- `exchange_rates` - Historical exchange rate data

**Custom Types**:
- `crypto_type` - bitcoin, ethereum, usdt, naira, swubs
- `swap_status` - pending, processing, completed, failed, cancelled

**Key Features**:
- External API integration support
- Rate tracking and caching
- Comprehensive swap metadata

### 3. Security Enhancements (`003_security_enhancements.sql`)
**Purpose**: Adds comprehensive security and audit logging
**Tables Created**:
- `audit_logs` - Comprehensive security audit trail

**Functions Added**:
- `log_audit_event()` - Centralized audit logging
- `cleanup_old_audit_logs()` - Data retention management
- `update_user_balance()` - Audited balance updates
- `create_escrow_with_audit()` - Audited escrow creation
- `release_escrow_with_audit()` - Audited escrow release
- `detect_suspicious_activity()` - Security monitoring

**Key Features**:
- Comprehensive audit trail
- Suspicious activity detection
- Secure PIN handling with salt
- Data retention policies

### 4. Notifications Schema (`004_notifications_schema.sql`)
**Purpose**: Adds notification and session management
**Tables Created**:
- `notifications` - User notifications
- `otp_codes` - OTP verification codes
- `user_settings` - User preferences
- `sessions` - Session management
- `password_reset_tokens` - Password reset functionality

**Functions Added**:
- `send_notification()` - Send notifications to users
- `mark_notification_read()` - Mark notifications as read
- `cleanup_expired_data()` - Clean up expired data

**Key Features**:
- Multi-type notifications
- User preference management
- Session tracking
- Automatic cleanup

## ⚙️ Function Files

### 1. Balance Functions (`002_balance_functions.sql`)
**Purpose**: Atomic balance operations
**Functions**:
- `create_user_balance()` - Auto-create balance on profile creation
- `update_balance()` - Atomic balance updates
- `transfer_balance()` - Atomic P2P transfers
- `lock_balance_for_escrow()` - Lock funds for escrow
- `release_escrow_balance()` - Release escrow funds

**Key Features**:
- Deadlock prevention
- Atomic operations
- Balance validation
- Transaction integration

### 2. Real-time Triggers (`004_realtime_triggers.sql`)
**Purpose**: Real-time notifications via PostgreSQL NOTIFY
**Functions**:
- `notify_balance_change()` - Balance update notifications
- `notify_transaction_change()` - Transaction status notifications
- `notify_escrow_change()` - Escrow status notifications
- `notify_referral_change()` - New referral notifications
- `notify_commission_change()` - Commission earned notifications

**Key Features**:
- Real-time updates
- JSON payload notifications
- Supabase real-time integration

### 3. Referral Functions (`005_referral_functions.sql`)
**Purpose**: Multi-level referral system
**Functions**:
- `generate_referral_code()` - Generate unique codes
- `create_referral()` - Create referral relationships
- `award_commission()` - Multi-level commission calculation
- `get_referral_tree()` - Recursive referral tree
- `get_referral_stats()` - Referral statistics
- `get_user_referral_code()` - Get user's referral code

**Key Features**:
- 3-level commission structure (5%, 3%, 2%)
- Unique code generation
- Recursive tree traversal
- Automatic balance updates

### 4. Performance Functions (`006_performance_functions.sql`)
**Purpose**: Optimized queries for common operations
**Functions**:
- `get_user_transactions()` - Paginated transaction history
- `get_referral_earnings_summary()` - Referral earnings summary
- `search_products()` - Full-text product search
- `get_active_escrows_with_timeout()` - Active escrows with expiry
- `update_balance_atomic()` - Atomic balance updates

**Key Features**:
- Pagination support
- Full-text search
- Performance optimization
- Batch operations

### 5. Advanced Performance (`007_advanced_performance.sql`)
**Purpose**: Production-scale performance optimizations
**Features**:
- `user_stats` - Materialized view for user statistics
- `get_user_dashboard_data()` - Single-query dashboard data
- `batch_update_balances()` - Batch balance operations
- `cleanup_old_data()` - Data maintenance
- `get_slow_queries()` - Query performance monitoring

**Key Features**:
- Materialized views
- Batch operations
- Performance monitoring
- Data partitioning preparation

## 🔒 Security Policies (`003_row_level_security.sql`)

### Row Level Security (RLS)
All tables have RLS enabled with comprehensive policies:

**User Data Access**:
- Users can only access their own data
- Admins can access all data
- Service role can perform system operations

**Transaction Security**:
- Users can only see transactions they're involved in
- Balance updates require service role
- Escrow operations are strictly controlled

**Marketplace Security**:
- Public products are visible to all
- Sellers can manage their own products
- Private data is protected

## 🚀 Execution Order

### For New Database Setup:
1. **Migrations** (in order):
   ```sql
   -- 1. Core schema
   \i sql/migrations/001_initial_schema.sql
   
   -- 2. Crypto functionality
   \i sql/migrations/002_crypto_tables.sql
   
   -- 3. Security enhancements
   \i sql/migrations/003_security_enhancements.sql
   
   -- 4. Notifications
   \i sql/migrations/004_notifications_schema.sql
   ```

2. **Functions** (in order):
   ```sql
   -- 1. Balance operations
   \i sql/functions/002_balance_functions.sql
   
   -- 2. Real-time triggers
   \i sql/functions/004_realtime_triggers.sql
   
   -- 3. Referral system
   \i sql/functions/005_referral_functions.sql
   
   -- 4. Performance functions
   \i sql/functions/006_performance_functions.sql
   
   -- 5. Advanced performance
   \i sql/functions/007_advanced_performance.sql
   ```

3. **Security Policies**:
   ```sql
   -- Row level security
   \i sql/policies/003_row_level_security.sql
   ```

### For Supabase Setup:
1. Copy each file content to Supabase SQL Editor
2. Execute in the order specified above
3. Enable real-time for required tables:
   ```sql
   ALTER PUBLICATION supabase_realtime ADD TABLE balances;
   ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
   ALTER PUBLICATION supabase_realtime ADD TABLE escrows;
   ALTER PUBLICATION supabase_realtime ADD TABLE referrals;
   ALTER PUBLICATION supabase_realtime ADD TABLE commissions;
   ALTER PUBLICATION supabase_realtime ADD TABLE products;
   ```

## 🔧 Maintenance Scripts

### Regular Maintenance:
```sql
-- Clean up old audit logs (run monthly)
SELECT cleanup_old_audit_logs(365);

-- Clean up expired data (run daily)
SELECT cleanup_expired_data();

-- Refresh user statistics (run hourly)
SELECT refresh_user_stats();

-- Clean up old data (run weekly)
SELECT cleanup_old_data(90);
```

### Performance Monitoring:
```sql
-- Check slow queries
SELECT * FROM get_slow_queries();

-- Monitor suspicious activity
SELECT * FROM detect_suspicious_activity();
```

## 📊 Key Metrics and Monitoring

### Database Health:
- Monitor query performance with `get_slow_queries()`
- Track suspicious activity with `detect_suspicious_activity()`
- Regular cleanup with maintenance functions

### Business Metrics:
- User statistics via `user_stats` materialized view
- Referral performance via referral functions
- Transaction volumes via performance functions

## 🛡️ Security Features

### Data Protection:
- Row Level Security on all tables
- Comprehensive audit logging
- Secure PIN handling with salt
- Session management

### Access Control:
- Role-based access (buyer, seller, affiliate, admin)
- Service role for system operations
- User-specific data isolation

### Monitoring:
- Failed login attempt tracking
- PIN verification failure monitoring
- High-value transaction alerts
- Comprehensive audit trail

## 🔄 Real-time Features

### Live Updates:
- Balance changes
- Transaction status updates
- Escrow status changes
- New referrals and commissions
- Product updates

### Integration:
- PostgreSQL NOTIFY/LISTEN
- Supabase real-time subscriptions
- JSON payload notifications

## 📈 Performance Optimizations

### Indexes:
- Comprehensive indexing strategy
- Partial indexes for active data
- Composite indexes for common queries

### Functions:
- Optimized query functions
- Batch operations
- Materialized views for statistics

### Maintenance:
- Automatic cleanup functions
- Data retention policies
- Performance monitoring

---

## 🚨 Important Notes

1. **Backup First**: Always backup your database before running migrations
2. **Test Environment**: Test all scripts in a development environment first
3. **Dependencies**: Run scripts in the specified order
4. **Permissions**: Ensure proper database permissions for script execution
5. **Monitoring**: Set up monitoring for the maintenance functions

## 📞 Support

For issues with the database scripts:
1. Check the execution order
2. Verify database permissions
3. Review error logs
4. Test in development environment first

---

*Last updated: February 5, 2026*