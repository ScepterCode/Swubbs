# Requirements Document

## Introduction

Swubs is a progressive web app (PWA) that delivers a unified lifestyle super wallet experience via browser, featuring secure payments, multi-brand marketplace, P2P transfers via phone numbers, and viral referrals. The system is optimized for Nigeria's mobile web users with lightweight UI and real-time updates.

## Glossary

- **Swubs_System**: The complete web application including frontend, backend, and database
- **Wallet_Service**: Component managing user balances and token transfers
- **Escrow_Service**: Component managing secure transactions between buyers and sellers
- **Referral_Service**: Component managing affiliate relationships and commissions
- **Auth_Service**: Component managing user authentication and authorization
- **Marketplace_Service**: Component managing product listings and purchases
- **Crypto_Service**: Component managing cryptocurrency swaps and integrations
- **Notification_Service**: Component managing real-time updates and notifications

## Requirements

### Requirement 1: User Authentication and Onboarding

**User Story:** As a new user, I want to create an account using my phone number or email, so that I can access the Swubs wallet securely.

#### Acceptance Criteria

1. WHEN a user provides a valid phone number, THE Auth_Service SHALL send an OTP verification code
2. WHEN a user provides a valid email and password, THE Auth_Service SHALL authenticate using email/password flow
3. WHEN a user successfully verifies their phone number, THE Auth_Service SHALL create a wallet with phone number as Wallet ID
4. WHEN a user completes authentication, THE Swubs_System SHALL display PWA install prompt
5. WHEN authentication fails, THE Auth_Service SHALL return descriptive error messages

### Requirement 2: Wallet Management and Balance Display

**User Story:** As a user, I want to view my wallet balance in real-time, so that I can track my Swubs tokens accurately.

#### Acceptance Criteria

1. WHEN a user accesses their wallet, THE Wallet_Service SHALL display current token balance
2. WHEN balance changes occur, THE Notification_Service SHALL update the display within 1 second
3. WHEN multiple sessions exist, THE Wallet_Service SHALL synchronize balance across all sessions
4. THE Wallet_Service SHALL maintain balance accuracy to 2 decimal places
5. WHEN network connectivity is lost, THE Swubs_System SHALL display cached balance with offline indicator

### Requirement 3: Peer-to-Peer Token Transfers

**User Story:** As a user, I want to send tokens to other users using their phone numbers, so that I can transfer money easily.

#### Acceptance Criteria

1. WHEN a user enters a valid phone number and amount, THE Wallet_Service SHALL initiate transfer
2. WHEN recipient is not registered, THE Notification_Service SHALL send SMS invitation
3. WHEN transfer is initiated, THE Wallet_Service SHALL verify sender has sufficient balance
4. WHEN transfer completes, THE Wallet_Service SHALL update both sender and recipient balances atomically
5. WHEN transfer fails, THE Wallet_Service SHALL maintain original balances and return error

### Requirement 4: Escrow-Protected Shopping

**User Story:** As a buyer, I want to purchase items with escrow protection, so that I can shop securely without risk of fraud.

#### Acceptance Criteria

1. WHEN a buyer initiates purchase, THE Escrow_Service SHALL lock the purchase amount from buyer's balance
2. WHEN escrow is created, THE Escrow_Service SHALL generate a unique PIN for the seller
3. WHEN buyer receives item and provides PIN, THE Escrow_Service SHALL release funds to seller
4. WHEN escrow times out, THE Escrow_Service SHALL return locked funds to buyer
5. WHEN dispute occurs, THE Escrow_Service SHALL maintain locked state until resolution

### Requirement 5: Marketplace Product Listings

**User Story:** As a seller, I want to list products in the marketplace, so that buyers can discover and purchase my items.

#### Acceptance Criteria

1. WHEN a seller creates a listing, THE Marketplace_Service SHALL store product details and images
2. WHEN buyers browse, THE Marketplace_Service SHALL display listings with accurate information
3. WHEN listing is purchased, THE Marketplace_Service SHALL update availability status
4. THE Marketplace_Service SHALL organize listings by sub-brand categories
5. WHEN search is performed, THE Marketplace_Service SHALL return relevant results

### Requirement 6: Referral and Affiliate System

**User Story:** As a user, I want to earn commissions by referring others, so that I can benefit from growing the platform.

#### Acceptance Criteria

1. WHEN a user generates referral link, THE Referral_Service SHALL create unique referral code
2. WHEN new user signs up with referral code, THE Referral_Service SHALL record referral relationship
3. WHEN referred user makes purchase, THE Referral_Service SHALL calculate and award commission
4. WHEN commission is earned, THE Notification_Service SHALL update referrer's earnings in real-time
5. THE Referral_Service SHALL support multi-level referral tracking

### Requirement 7: Cryptocurrency Integration

**User Story:** As a user, I want to swap between Swubs tokens and cryptocurrencies, so that I can access broader financial services.

#### Acceptance Criteria

1. WHEN user initiates crypto swap, THE Crypto_Service SHALL fetch current exchange rates
2. WHEN swap is confirmed, THE Crypto_Service SHALL execute trade via external API
3. WHEN swap completes, THE Wallet_Service SHALL update user balance accordingly
4. THE Crypto_Service SHALL store swap history for user reference
5. WHEN external API fails, THE Crypto_Service SHALL return error without affecting balance

### Requirement 8: Real-Time Notifications and Updates

**User Story:** As a user, I want to receive instant notifications about balance changes and transactions, so that I stay informed about my account activity.

#### Acceptance Criteria

1. WHEN balance changes, THE Notification_Service SHALL broadcast update to all user sessions
2. WHEN new referral joins, THE Notification_Service SHALL notify referrer immediately
3. WHEN escrow status changes, THE Notification_Service SHALL update both buyer and seller
4. THE Notification_Service SHALL maintain connection reliability with automatic reconnection
5. WHEN notification fails, THE Notification_Service SHALL queue for retry

### Requirement 9: Progressive Web App Features

**User Story:** As a mobile user, I want to install the app on my device, so that I can access it like a native mobile app.

#### Acceptance Criteria

1. THE Swubs_System SHALL provide web app manifest for installation
2. THE Swubs_System SHALL implement service worker for offline functionality
3. WHEN installed, THE Swubs_System SHALL function without browser UI
4. THE Swubs_System SHALL cache essential resources for offline access
5. WHEN network returns, THE Swubs_System SHALL sync pending actions

### Requirement 10: Security and Data Protection

**User Story:** As a user, I want my financial data and transactions to be secure, so that I can trust the platform with my money.

#### Acceptance Criteria

1. THE Auth_Service SHALL implement JWT-based authentication with secure token storage
2. THE Swubs_System SHALL enforce row-level security policies on all sensitive data
3. WHEN PIN is created, THE Escrow_Service SHALL hash PIN using secure algorithms
4. THE Swubs_System SHALL validate all inputs to prevent injection attacks
5. THE Swubs_System SHALL implement rate limiting on sensitive endpoints