# User Journey Flows - Swubs Application

## 🎯 Complete User Journeys by Type

---

## 1. 🛒 BUYER Journey

### Registration & Setup
```
1. Visit app → Click "Sign Up"
2. Enter phone number
3. Receive & enter OTP
4. Set password
5. Profile created as BUYER
6. Wallet auto-created with ₦0 balance
```

### Using the Wallet
```
Send Money Flow:
1. Go to Wallet Dashboard
2. Click "Send Money"
3. Enter recipient phone/wallet ID
4. Enter amount
5. Add description (optional)
6. Confirm transaction
7. Enter PIN/password
8. Money sent instantly
9. Both parties get notification

Receive Money:
1. Share your wallet ID/phone
2. Sender initiates transfer
3. Get real-time notification
4. Balance updates automatically
5. View in transaction history
```

### Shopping in Marketplace
```
Purchase Flow:
1. Browse Marketplace
2. Search/filter products
3. Click product card
4. View details
5. Click "Buy Now"
6. Choose escrow option (recommended)
7. Enter 4-digit PIN
8. Funds locked in escrow
9. Seller notified
10. Wait for delivery
11. Confirm receipt
12. Enter PIN to release escrow
13. Seller receives payment
14. Transaction complete
```

### Crypto Swapping
```
Swap Flow:
1. Go to Crypto Dashboard
2. Select "From" currency (e.g., NGN)
3. Select "To" currency (e.g., USD)
4. Enter amount
5. View exchange rate
6. Click "Swap"
7. Confirm transaction
8. Swap processed
9. Balance updated
10. View in swap history
```

---

## 2. 🏪 SELLER Journey

### Becoming a Seller
```
1. Start as BUYER
2. Go to Profile Settings
3. Click "Become a Seller"
4. Complete verification form
5. Upload business documents (optional)
6. Role upgraded to SELLER
7. Access Product Management
```

### Listing Products
```
Create Product Flow:
1. Go to Marketplace
2. Click "Add Product"
3. Fill product form:
   - Name
   - Description
   - Price
   - Category
   - Sub-brand
   - Upload images (up to 5)
4. Set availability
5. Click "Publish"
6. Product goes live
7. Appears in marketplace
```

### Managing Sales
```
Sale Flow:
1. Buyer purchases product
2. Get notification
3. Funds locked in escrow
4. View order details
5. Prepare & ship product
6. Update order status
7. Buyer confirms receipt
8. Buyer releases escrow
9. Funds transferred to wallet
10. Commission deducted (if buyer was referred)
11. View in sales history
```

### Product Management
```
Update Product:
1. Go to "My Products"
2. Click product to edit
3. Update details
4. Save changes
5. Product updated live

Delete Product:
1. Go to "My Products"
2. Click delete icon
3. Confirm deletion
4. Product removed
```

---

## 3. 💰 AFFILIATE Journey

### Becoming an Affiliate
```
1. Start as BUYER
2. Go to Referrals page
3. Click "Join Affiliate Program"
4. Read terms & conditions
5. Accept agreement
6. Role upgraded to AFFILIATE
7. Referral code generated
```

### Referring Users
```
Referral Flow:
1. Go to Referral Dashboard
2. Copy referral link/code
3. Share via:
   - WhatsApp
   - SMS
   - Email
   - Social media
4. Friend clicks link
5. Friend registers
6. Referral relationship created
7. You see them in referral tree
```

### Earning Commissions
```
Commission Flow:
1. Your referral (Level 1) makes transaction
2. System calculates 5% commission
3. Commission auto-credited to wallet
4. Get notification
5. View in commission history

Multi-Level Example:
You → John (Level 1) → Mary (Level 2) → Tom (Level 3)

John spends ₦1,000:
- You earn ₦50 (5%)

Mary spends ₦1,000:
- You earn ₦30 (3%)
- John earns ₦50 (5%)

Tom spends ₦1,000:
- You earn ₦20 (2%)
- John earns ₦30 (3%)
- Mary earns ₦50 (5%)
```

### Tracking Performance
```
Analytics Flow:
1. Go to Referral Dashboard
2. View stats:
   - Total referrals
   - Direct referrals
   - Total commissions
   - This month earnings
3. View referral tree
4. See commission history
5. Export reports
6. Track trends
```

---

## 4. 👑 ADMIN Journey

### Admin Access
```
1. Assigned ADMIN role by system
2. Login with admin credentials
3. Access Admin Dashboard
4. Full system access granted
```

### User Management
```
Manage Users Flow:
1. Go to Admin Dashboard
2. Click "User Management"
3. View all users
4. Filter by role/status
5. Select user
6. View user details
7. Actions:
   - Change role
   - Suspend account
   - View activity
   - Reset password
   - View transactions
```

### Monitoring System
```
Monitoring Flow:
1. View system dashboard
2. Check metrics:
   - Total users
   - Active transactions
   - Revenue
   - Escrows
3. View audit logs
4. Check suspicious activity
5. Review alerts
6. Take action if needed
```

### Dispute Resolution
```
Dispute Flow:
1. Receive dispute notification
2. Go to Escrow Management
3. View disputed escrow
4. Review evidence:
   - Buyer claims
   - Seller response
   - Transaction history
   - Communication logs
5. Make decision:
   - Release to seller
   - Refund to buyer
   - Split amount
6. Execute resolution
7. Notify both parties
8. Log in audit trail
```

---

## 🔄 Cross-User Interactions

### P2P Transfer (Buyer to Buyer)
```
Sender (Buyer A):
1. Initiates transfer
2. Enters recipient details
3. Confirms amount
4. Balance deducted

Recipient (Buyer B):
1. Gets notification
2. Balance credited
3. Views transaction

Both:
- See in transaction history
- Get real-time updates
```

### Marketplace Purchase (Buyer + Seller)
```
Buyer:
1. Browses products
2. Selects product
3. Creates escrow
4. Waits for delivery
5. Confirms receipt
6. Releases escrow

Seller:
1. Gets order notification
2. Views order details
3. Prepares product
4. Ships to buyer
5. Updates status
6. Waits for release
7. Receives payment

System:
- Locks funds in escrow
- Tracks order status
- Handles notifications
- Processes payment
- Records transaction
```

### Referral Commission (Affiliate + Buyer)
```
Affiliate:
1. Shares referral link
2. Tracks referrals
3. Views commission earnings

Referred Buyer:
1. Registers via link
2. Makes transactions
3. Generates commissions

System:
1. Links referral relationship
2. Monitors transactions
3. Calculates commissions
4. Credits affiliate wallet
5. Sends notifications
6. Updates statistics
```

---

## 📱 Real-time Notifications

### All Users Receive Notifications For:

**Wallet Events:**
- Balance changes
- Money received
- Money sent
- Low balance alerts

**Transaction Events:**
- Transaction initiated
- Transaction completed
- Transaction failed
- Transaction cancelled

**Escrow Events:**
- Escrow created
- Escrow locked
- Escrow released
- Escrow expired
- Escrow disputed

**Marketplace Events:**
- Product purchased
- Order shipped
- Order delivered
- Product review

**Referral Events (Affiliates):**
- New referral
- Commission earned
- Milestone reached
- Performance updates

**System Events:**
- Security alerts
- System updates
- Maintenance notices
- Feature announcements

---

## 🎮 Feature Access Matrix

### What Each User Type Can Do:

```
┌─────────────────────────────────────────────────────┐
│                    FEATURES                         │
├──────────────┬────────┬────────┬──────────┬────────┤
│   Feature    │ Buyer  │ Seller │ Affiliate│ Admin  │
├──────────────┼────────┼────────┼──────────┼────────┤
│ Wallet       │   ✅   │   ✅   │    ✅    │   ✅   │
│ Transfers    │   ✅   │   ✅   │    ✅    │   ✅   │
│ Buy Products │   ✅   │   ✅   │    ✅    │   ✅   │
│ Sell Products│   ❌   │   ✅   │    ❌    │   ✅   │
│ Referrals    │   ❌   │   ❌   │    ✅    │   ✅   │
│ Commissions  │   ❌   │   ❌   │    ✅    │   ✅   │
│ Crypto Swap  │   ✅   │   ✅   │    ✅    │   ✅   │
│ Escrow       │   ✅   │   ✅   │    ✅    │   ✅   │
│ Admin Panel  │   ❌   │   ❌   │    ❌    │   ✅   │
│ User Mgmt    │   ❌   │   ❌   │    ❌    │   ✅   │
│ Audit Logs   │   ❌   │   ❌   │    ❌    │   ✅   │
└──────────────┴────────┴────────┴──────────┴────────┘
```

---

## 🚀 Getting Started Guide

### For New Users (Buyers):
1. **Register** → Enter phone & verify OTP
2. **Add Funds** → Deposit money to wallet
3. **Explore** → Browse marketplace
4. **Shop** → Buy products with escrow
5. **Transfer** → Send money to friends

### For Sellers:
1. **Start as Buyer** → Complete registration
2. **Upgrade** → Become a seller
3. **List Products** → Add your inventory
4. **Manage** → Track orders & sales
5. **Earn** → Receive payments

### For Affiliates:
1. **Start as Buyer** → Complete registration
2. **Join Program** → Become an affiliate
3. **Get Code** → Generate referral link
4. **Share** → Refer friends & family
5. **Earn** → Collect commissions

### For Admins:
1. **System Access** → Login with admin credentials
2. **Monitor** → Check system health
3. **Manage** → Handle users & disputes
4. **Analyze** → Review analytics
5. **Maintain** → Keep system running

---

**All user journeys are fully implemented and operational!** 🎉
