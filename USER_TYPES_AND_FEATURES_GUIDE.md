# Swubs User Types and Features Guide

**Date:** February 5, 2026  
**Application:** Swubs - Lifestyle Super Wallet  

## 📋 Table of Contents
1. [User Types Overview](#user-types-overview)
2. [Buyer Features](#buyer-features)
3. [Seller Features](#seller-features)
4. [Affiliate Features](#affiliate-features)
5. [Admin Features](#admin-features)
6. [Common Features (All Users)](#common-features-all-users)
7. [Dashboard Breakdown](#dashboard-breakdown)
8. [Available Functions](#available-functions)

---

## User Types Overview

Swubs has **4 user types** defined in the database:

```sql
CREATE TYPE user_role AS ENUM ('buyer', 'seller', 'affiliate', 'admin');
```

### User Type Hierarchy

```
┌─────────────────────────────────────────┐
│              ADMIN                      │
│  (Full system access & management)      │
└─────────────────────────────────────────┘
              ↓
┌─────────────────────────────────────────┐
│           AFFILIATE                     │
│  (Referral system + All buyer features) │
└─────────────────────────────────────────┘
              ↓
┌──────────────────┬──────────────────────┐
│     SELLER       │       BUYER          │
│  (Marketplace +  │  (Basic wallet +     │
│   All buyer)     │   Transactions)      │
└──────────────────┴──────────────────────┘
```

### Default User Type
- **New users start as:** `buyer`
- **Can upgrade to:** `seller` or `affiliate` (or both)
- **Admin:** Assigned manually by system administrators

---

## 🛒 Buyer Features

**Role:** `buyer` (Default for all new users)

### Dashboard Components
1. **Wallet Dashboard** (`/wallet`)
   - Balance card showing current balance
   - Quick transfer form
   - Recent transactions list
   - Transaction filters (type, status, date)
   - Offline action queue (PWA)

2. **Marketplace Browser** (`/marketplace`)
   - Product grid with search
   - Category filters
   - Product cards with images
   - Purchase modal with escrow option
   - Order tracking

3. **Crypto Dashboard** (`/crypto`)
   - Exchange rates card
   - Crypto swap interface
   - Swap history
   - Real-time rate updates

### Available Functions

#### Wallet Operations
```typescript
// View balance
GET /api/v1/wallet/balance

// Send money (P2P transfer)
POST /api/v1/wallet/transfer
{
  to_user_id: UUID,
  amount: number,
  description: string
}

// View transaction history
GET /api/v1/wallet/transactions
```

#### Marketplace Operations
```typescript
// Browse products
GET /api/v1/marketplace/products
  ?category=string
  &search=string
  &min_price=number
  &max_price=number

// View product details
GET /api/v1/marketplace/products/:id

// Purchase with escrow
POST /api/v1/escrow/create
{
  product_id: UUID,
  seller_id: UUID,
  amount: number,
  pin: string
}

// Track order
GET /api/v1/escrow/:id
```

#### Crypto Operations
```typescript
// Get exchange rates
GET /api/v1/crypto/rates

// Swap currencies
POST /api/v1/crypto/swap
{
  from_currency: string,
  to_currency: string,
  amount: number
}

// View swap history
GET /api/v1/crypto/swaps
```

### Database Access (Row Level Security)
- ✅ View own profile
- ✅ Update own profile
- ✅ View own balance
- ✅ View own transactions
- ✅ View available products
- ✅ View escrows they participate in
- ✅ View own notifications
- ✅ View own settings

---

## 🏪 Seller Features

**Role:** `seller` (Includes all buyer features + seller-specific)

### Additional Dashboard Components
1. **Seller Dashboard** (Extended `/marketplace`)
   - Product management section
   - Add/Edit product form
   - Sales analytics
   - Active listings
   - Sold items history

2. **Sales Analytics**
   - Total sales
   - Revenue tracking
   - Product performance
   - Customer insights

### Additional Functions

#### Product Management
```typescript
// Create product
POST /api/v1/marketplace/products
{
  name: string,
  description: string,
  price: number,
  category: string,
  sub_brand: string,
  image_urls: string[]
}

// Update product
PUT /api/v1/marketplace/products/:id
{
  name: string,
  price: number,
  is_available: boolean
}

// Delete product
DELETE /api/v1/marketplace/products/:id

// View own products
GET /api/v1/marketplace/products/mine
```

#### Escrow Management (Seller Side)
```typescript
// View escrows as seller
GET /api/v1/escrow/as-seller

// Release escrow (after delivery)
POST /api/v1/escrow/:id/release
{
  pin: string
}
```

### Additional Database Access
- ✅ Create products
- ✅ Update own products
- ✅ Delete own products
- ✅ View own products
- ✅ View escrows as seller
- ✅ Receive payments from escrow

---

## 💰 Affiliate Features

**Role:** `affiliate` (Includes all buyer features + referral system)

### Additional Dashboard Components
1. **Referral Dashboard** (`/referrals`)
   - Referral stats card (total referrals, earnings)
   - Referral link generator
   - Referral tree visualization
   - Commission history
   - Recent commissions
   - Performance analytics chart
   - Referral notification manager

2. **Commission Tracking**
   - Total commissions earned
   - This month's commissions
   - Commission breakdown by level
   - Active referrals count

### Additional Functions

#### Referral System
```typescript
// Generate referral code
POST /api/v1/referrals/generate-code
{
  custom_code?: string // Optional custom code
}

// Get referral code
GET /api/v1/referrals/my-code

// View referral tree
GET /api/v1/referrals/tree
  ?max_depth=3

// Get referral statistics
GET /api/v1/referrals/stats
// Returns:
{
  total_referrals: number,
  direct_referrals: number,
  total_commissions: number,
  this_month_commissions: number,
  active_referrals: number
}

// View commission history
GET /api/v1/referrals/commissions
  ?start_date=date
  &end_date=date
```

#### Commission Structure
```
Level 1 (Direct Referral): 5% commission
Level 2 (Indirect): 3% commission
Level 3 (Third Level): 2% commission
```

### How Commissions Work
1. User A refers User B (Level 1)
2. User B makes a transaction of ₦1,000
3. User A earns ₦50 (5% commission)
4. If User B refers User C (Level 2 for User A)
5. User C makes a transaction of ₦1,000
6. User A earns ₦30 (3% commission)

### Additional Database Access
- ✅ Create referral relationships
- ✅ View referrals they're involved in
- ✅ View their commissions
- ✅ Receive commission payments automatically

---

## 👑 Admin Features

**Role:** `admin` (Full system access)

### Admin Dashboard Components
1. **System Overview**
   - Total users
   - Total transactions
   - Total revenue
   - Active escrows
   - System health

2. **User Management**
   - View all users
   - Manage user roles
   - Suspend/activate accounts
   - View user activity

3. **Transaction Monitoring**
   - View all transactions
   - Monitor suspicious activity
   - Audit logs
   - Dispute resolution

4. **Marketplace Management**
   - View all products
   - Moderate listings
   - Category management
   - Featured products

5. **Analytics Dashboard**
   - Revenue analytics
   - User growth
   - Transaction trends
   - Commission payouts

### Admin Functions

#### User Management
```typescript
// View all users
GET /api/v1/admin/users
  ?role=string
  &status=string

// Update user role
PUT /api/v1/admin/users/:id/role
{
  role: 'buyer' | 'seller' | 'affiliate' | 'admin'
}

// Suspend user
POST /api/v1/admin/users/:id/suspend
{
  reason: string
}
```

#### System Monitoring
```typescript
// View audit logs
GET /api/v1/admin/audit-logs
  ?event_type=string
  &user_id=UUID
  &start_date=date

// Detect suspicious activity
GET /api/v1/admin/suspicious-activity

// System statistics
GET /api/v1/admin/stats
```

#### Transaction Management
```typescript
// View all transactions
GET /api/v1/admin/transactions

// View all escrows
GET /api/v1/admin/escrows

// Resolve dispute
POST /api/v1/admin/escrows/:id/resolve
{
  action: 'release' | 'refund',
  reason: string
}
```

### Full Database Access
- ✅ View all profiles
- ✅ View all balances
- ✅ View all transactions
- ✅ View all escrows
- ✅ View all referrals
- ✅ View all commissions
- ✅ View all products
- ✅ View all audit logs
- ✅ Manage system settings

---

## 🌟 Common Features (All Users)

These features are available to **all user types**:

### 1. Authentication & Profile
```typescript
// Register
POST /api/v1/auth/register
{
  phone: string,
  email?: string,
  password: string
}

// Login
POST /api/v1/auth/login
{
  phone: string,
  password: string
}

// Verify OTP
POST /api/v1/auth/verify-otp
{
  phone: string,
  otp: string
}

// Update profile
PUT /api/v1/auth/profile
{
  name: string,
  email: string
}
```

### 2. Notifications
```typescript
// Get notifications
GET /api/v1/notifications
  ?read=boolean
  &type=string

// Mark as read
PUT /api/v1/notifications/:id/read

// Notification preferences
PUT /api/v1/notifications/preferences
{
  email_notifications: boolean,
  sms_notifications: boolean,
  push_notifications: boolean
}
```

### 3. Settings
```typescript
// Get settings
GET /api/v1/settings

// Update settings
PUT /api/v1/settings
{
  language: string,
  currency: string,
  theme: 'light' | 'dark' | 'auto',
  two_factor_enabled: boolean
}
```

### 4. Real-time Updates
All users receive real-time notifications for:
- Balance changes
- Transaction status updates
- Escrow status changes
- Referral activities
- Commission earnings
- System notifications

### 5. PWA Features
- ✅ Offline support
- ✅ Install as app
- ✅ Push notifications
- ✅ Background sync
- ✅ Offline action queue

---

## 📊 Dashboard Breakdown

### Home Dashboard (All Users)
**Route:** `/`

**Components:**
- Welcome banner
- Quick stats (balance, pending transactions)
- Recent activity feed
- Quick actions (send money, buy crypto, browse marketplace)
- Notifications bell
- PWA install prompt

### Wallet Dashboard
**Route:** `/wallet`

**Components:**
1. **Balance Card**
   - Current balance display
   - Balance trend (up/down)
   - Quick actions (send, receive)

2. **Transfer Form**
   - Recipient selection
   - Amount input
   - Description field
   - Confirmation modal

3. **Transaction List**
   - Filterable by type, status, date
   - Transaction details modal
   - Export functionality
   - Pagination

4. **Offline Indicator**
   - Shows when offline
   - Queued actions count

### Marketplace Dashboard
**Route:** `/marketplace`

**Components:**
1. **Product Grid**
   - Product cards with images
   - Price, category, seller info
   - Quick view modal

2. **Search & Filters**
   - Search bar
   - Category filter
   - Price range filter
   - Sort options

3. **Purchase Modal** (Buyers)
   - Product details
   - Escrow option
   - PIN entry
   - Order confirmation

4. **Product Management** (Sellers)
   - Add product form
   - Edit product form
   - Product list with actions
   - Sales analytics

### Referral Dashboard
**Route:** `/referrals`

**Components:**
1. **Stats Cards**
   - Total referrals
   - Direct referrals
   - Total earnings
   - This month earnings

2. **Referral Link Generator**
   - Generate unique code
   - Copy link button
   - Share options

3. **Referral Tree**
   - Visual hierarchy
   - Level indicators
   - Commission amounts

4. **Commission History**
   - Filterable list
   - Date range selector
   - Export functionality

5. **Performance Analytics**
   - Charts and graphs
   - Trend analysis
   - Top performers

### Crypto Dashboard
**Route:** `/crypto`

**Components:**
1. **Exchange Rates Card**
   - Real-time rates
   - Currency pairs
   - Last updated timestamp

2. **Swap Interface**
   - From/To currency selectors
   - Amount input
   - Exchange rate display
   - Swap button

3. **Swap History**
   - Past swaps list
   - Status indicators
   - Transaction details

---

## 🔧 Available Functions

### Database Functions (Backend)

#### Balance Management
```sql
-- Create user balance (automatic on profile creation)
create_user_balance()

-- Update balance atomically
update_balance(user_id UUID, amount NUMERIC)

-- Transfer between users
transfer_balance(from_user_id UUID, to_user_id UUID, amount NUMERIC)

-- Lock balance for escrow
lock_balance_for_escrow(user_id UUID, amount NUMERIC, escrow_id UUID)

-- Release escrow balance
release_escrow_balance(escrow_id UUID, pin_hash TEXT)
```

#### Referral System
```sql
-- Generate unique referral code
generate_referral_code(user_id UUID) RETURNS TEXT

-- Create referral relationship
create_referral(referrer_id UUID, referred_id UUID, code TEXT)

-- Award commission (automatic on transactions)
award_commission(transaction_id UUID, referred_user_id UUID, amount NUMERIC)

-- Get referral tree
get_referral_tree(user_id UUID, max_depth INTEGER)

-- Get referral statistics
get_referral_stats(user_id UUID)
```

#### Notifications
```sql
-- Send notification
send_notification(user_id UUID, type TEXT, title TEXT, message TEXT, data JSONB)

-- Mark notification as read
mark_notification_read(notification_id UUID, user_id UUID)

-- Cleanup expired data
cleanup_expired_data()
```

#### Security & Audit
```sql
-- Log audit event
log_audit_event(user_id UUID, event_type TEXT, description TEXT)

-- Detect suspicious activity
detect_suspicious_activity()

-- Check if user is admin
is_admin() RETURNS BOOLEAN
```

### Frontend Services

#### Wallet Service
```typescript
class WalletService {
  getBalance(): Promise<Balance>
  transfer(data: TransferData): Promise<Transaction>
  getTransactions(filters?: Filters): Promise<Transaction[]>
  getTransactionDetails(id: string): Promise<Transaction>
}
```

#### Marketplace Service
```typescript
class MarketplaceService {
  getProducts(filters?: Filters): Promise<Product[]>
  getProduct(id: string): Promise<Product>
  createProduct(data: ProductData): Promise<Product>
  updateProduct(id: string, data: ProductData): Promise<Product>
  deleteProduct(id: string): Promise<void>
}
```

#### Escrow Service
```typescript
class EscrowService {
  createEscrow(data: EscrowData): Promise<Escrow>
  getEscrow(id: string): Promise<Escrow>
  releaseEscrow(id: string, pin: string): Promise<Escrow>
  getEscrowsAsBuyer(): Promise<Escrow[]>
  getEscrowsAsSeller(): Promise<Escrow[]>
}
```

#### Referral Service
```typescript
class ReferralService {
  generateCode(customCode?: string): Promise<string>
  getMyCode(): Promise<string>
  getReferralTree(maxDepth?: number): Promise<ReferralTree>
  getStats(): Promise<ReferralStats>
  getCommissions(filters?: Filters): Promise<Commission[]>
}
```

#### Crypto Service
```typescript
class CryptoService {
  getExchangeRates(): Promise<ExchangeRate[]>
  swap(data: SwapData): Promise<CryptoSwap>
  getSwapHistory(): Promise<CryptoSwap[]>
  getSwapDetails(id: string): Promise<CryptoSwap>
}
```

---

## 🎯 Feature Matrix

| Feature | Buyer | Seller | Affiliate | Admin |
|---------|-------|--------|-----------|-------|
| **Wallet** |
| View balance | ✅ | ✅ | ✅ | ✅ |
| Send money | ✅ | ✅ | ✅ | ✅ |
| Receive money | ✅ | ✅ | ✅ | ✅ |
| Transaction history | ✅ | ✅ | ✅ | ✅ |
| **Marketplace** |
| Browse products | ✅ | ✅ | ✅ | ✅ |
| Purchase products | ✅ | ✅ | ✅ | ✅ |
| Create products | ❌ | ✅ | ❌ | ✅ |
| Manage products | ❌ | ✅ | ❌ | ✅ |
| **Escrow** |
| Create escrow | ✅ | ✅ | ✅ | ✅ |
| Release escrow | ✅ | ✅ | ✅ | ✅ |
| **Referrals** |
| Generate code | ❌ | ❌ | ✅ | ✅ |
| Refer users | ❌ | ❌ | ✅ | ✅ |
| Earn commissions | ❌ | ❌ | ✅ | ✅ |
| View referral tree | ❌ | ❌ | ✅ | ✅ |
| **Crypto** |
| View rates | ✅ | ✅ | ✅ | ✅ |
| Swap currencies | ✅ | ✅ | ✅ | ✅ |
| **Admin** |
| View all users | ❌ | ❌ | ❌ | ✅ |
| Manage roles | ❌ | ❌ | ❌ | ✅ |
| View audit logs | ❌ | ❌ | ❌ | ✅ |
| System settings | ❌ | ❌ | ❌ | ✅ |

---

## 🚀 Getting Started by User Type

### As a Buyer
1. Register with phone number
2. Verify OTP
3. Add funds to wallet
4. Browse marketplace
5. Purchase products with escrow
6. Swap cryptocurrencies

### As a Seller
1. Start as buyer
2. Upgrade to seller role
3. Create product listings
4. Manage inventory
5. Receive payments via escrow
6. Track sales analytics

### As an Affiliate
1. Start as buyer
2. Upgrade to affiliate role
3. Generate referral code
4. Share with friends
5. Earn commissions on their transactions
6. Track referral performance

### As an Admin
1. Assigned by system
2. Access admin dashboard
3. Monitor system health
4. Manage users and roles
5. Review audit logs
6. Handle disputes

---

## 📱 Mobile Experience (PWA)

All user types get:
- ✅ Installable as mobile app
- ✅ Offline functionality
- ✅ Push notifications
- ✅ Background sync
- ✅ Fast loading
- ✅ Native-like experience

---

**This guide covers all user types, features, dashboards, and functions available in the Swubs application as of February 5, 2026.**
