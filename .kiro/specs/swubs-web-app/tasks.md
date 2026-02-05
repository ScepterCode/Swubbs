# Implementation Plan: Swubs Web App

## Overview

This implementation plan creates a progressive web app (PWA) with React TypeScript frontend, FastAPI Python backend, and Supabase as Backend-as-a-Service. The system includes wallet management, P2P transfers, escrow-protected marketplace, referral system, and cryptocurrency integration.

The plan builds incrementally from project setup through complete system deployment, with property-based testing integrated throughout to ensure correctness.

## Tasks

- [x] 1. Project Setup and Infrastructure
  - [x] 1.1 Initialize React TypeScript frontend project
    - Create Vite + React + TypeScript project with PWA template
    - Configure Tailwind CSS v4 for styling
    - Set up ESLint, Prettier, and TypeScript strict configuration
    - Install dependencies: React Router v7, TanStack Query, Zustand, Supabase JS
    - Configure PWA manifest and service worker basics
    - _Requirements: 9.1, 9.2_

  - [x] 1.2 Initialize FastAPI backend project
    - Create FastAPI project with proper directory structure
    - Set up virtual environment and core dependencies (FastAPI, Pydantic, Supabase client)
    - Configure CORS middleware for frontend integration
    - Set up development server with hot reload
    - Create basic health check endpoint
    - _Requirements: 10.1_

  - [x] 1.3 Configure Supabase project and database schema
    - Create Supabase project and configure environment variables
    - Set up core database tables (profiles, balances, transactions, escrows, referrals, commissions)
    - Define custom types (user_role, transaction_type, transaction_status, escrow_status)
    - Configure Row Level Security policies for all tables
    - Set up real-time subscriptions and triggers
    - _Requirements: 1.3, 2.1, 10.2_

- [-] 2. Authentication System Implementation
  - [x] 2.1 Implement backend authentication middleware
    - Create JWT token verification middleware for FastAPI
    - Implement user profile creation and phone validation utilities
    - Add authentication decorators for protected endpoints
    - Create user lookup by phone number functionality
    - _Requirements: 1.1, 1.2, 10.1_

  - [x] 2.2 Write property test for authentication
    - **Property 1: Valid phone numbers receive OTP codes**
    - **Property 2: Valid credentials authenticate successfully**
    - **Property 3: Phone verification creates wallet with matching ID**
    - **Validates: Requirements 1.1, 1.2, 1.3**

  - [x] 2.3 Build frontend authentication components
    - Create AuthProvider context with Supabase Auth integration
    - Build LoginForm with phone/email options and validation
    - Implement SignupForm with OTP verification flow
    - Create ProtectedRoute component for route guarding
    - Add authentication state management with Zustand
    - _Requirements: 1.1, 1.2, 1.4_

  - [x] 2.4 Write property test for authentication UI
    - **Property 4: Authentication completion shows PWA install prompt**
    - **Property 5: Authentication failures return descriptive errors**
    - **Validates: Requirements 1.4, 1.5**

- [x] 3. Core Wallet System Implementation
  - [x] 3.1 Implement wallet balance management backend
    - Create balance service with atomic update operations
    - Implement real-time balance change triggers
    - Add balance synchronization across sessions
    - Handle balance precision to 2 decimal places
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.2 Build wallet dashboard frontend
    - Create WalletDashboard with real-time balance display
    - Implement balance synchronization across browser sessions
    - Add offline balance caching with offline indicators
    - Handle balance formatting and currency display
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.3 Write property tests for wallet balance
    - **Property 6: Wallet displays current token balance for all users**
    - **Property 7: Balance changes update display within 1 second**
    - **Property 8: Multiple sessions synchronize balance correctly**
    - **Property 9: Balance maintains 2 decimal place accuracy**
    - **Property 10: Offline mode displays cached balance with indicator**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

- [x] 4. P2P Transfer System Implementation
  - [x] 4.1 Implement transfer backend services
    - Create transfer endpoint with balance verification
    - Implement phone number lookup and validation
    - Add unregistered user invitation logic via SMS
    - Handle atomic balance updates for sender and receiver
    - Add transfer status tracking and error handling
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 4.2 Build transfer UI components
    - Create TransferForm with phone number input and validation
    - Implement amount input with real-time balance checking
    - Add transfer confirmation modal with transaction details
    - Handle SMS invitation flow for unregistered users
    - Create transfer success/error feedback
    - _Requirements: 3.1, 3.2, 3.5_

  - [x] 4.3 Write property tests for P2P transfers
    - **Property 11: Valid phone/amount pairs initiate transfers**
    - **Property 12: Unregistered recipients receive SMS invitations**
    - **Property 13: Transfers verify sufficient sender balance**
    - **Property 14: Completed transfers update both balances atomically**
    - **Property 15: Failed transfers maintain original balances**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

- [x] 5. Transaction History System
  - [x] 5.1 Implement transaction history backend
    - Create transaction history endpoint with pagination
    - Add real-time transaction updates via Supabase subscriptions
    - Implement transaction filtering and search functionality
    - Handle transaction status updates and metadata
    - _Requirements: 2.1, 8.1_

  - [x] 5.2 Build transaction history UI
    - Create TransactionList component with infinite scroll
    - Add real-time transaction updates display
    - Implement transaction filtering and search interface
    - Handle transaction status indicators and details
    - _Requirements: 2.1, 8.1_

- [-] 6. Escrow System Implementation
  - [x] 6.1 Implement escrow backend services
    - Create escrow creation endpoint with fund locking
    - Implement secure PIN generation and hashing
    - Build escrow release logic with PIN verification
    - Add timeout handling with automatic fund return
    - Handle dispute status management
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 6.2 Build escrow UI components
    - Create PurchaseModal with escrow protection option
    - Build OrderTracker for buyers and sellers
    - Implement PIN entry component for fund release
    - Add escrow status indicators and progress tracking
    - Handle timeout notifications and automatic returns
    - _Requirements: 4.1, 4.3, 8.3_

  - [x] 6.3 Write property tests for escrow system
    - **Property 16: Purchase initiation locks buyer balance**
    - **Property 17: Escrow creation generates unique seller PINs**
    - **Property 18: Valid PIN entry releases funds to seller**
    - **Property 19: Escrow timeout returns funds to buyer**
    - **Property 20: Disputes maintain locked state until resolution**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

- [ ] 7. Marketplace System Implementation
  - [x] 7.1 Implement marketplace backend services
    - Create product CRUD endpoints with validation
    - Set up Supabase Storage for product image uploads
    - Implement product search and filtering by categories
    - Add product availability tracking and status updates
    - Create purchase initiation with escrow integration
    - _Requirements: 5.1, 5.3_

  - [x] 7.2 Build marketplace UI components
    - Create ProductGrid with responsive layout and infinite scroll
    - Build ProductCard components with image display
    - Implement product search and category filtering interface
    - Add product creation/editing forms for sellers
    - Integrate purchase flow with escrow system
    - _Requirements: 5.2, 5.4, 5.5_

  - [x] 7.3 Write property tests for marketplace
    - **Property 21: Seller listings store product details and images**
    - **Property 22: Buyer browsing displays accurate listing information**
    - **Property 23: Purchases update listing availability status**
    - **Property 24: Listings organize by sub-brand categories**
    - **Property 25: Search returns relevant results for all queries**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

- [ ] 8. Referral and Affiliate System Implementation
  - [x] 8.1 Implement referral backend logic
    - Create unique referral code generation system
    - Build multi-level referral relationship management
    - Implement commission calculation with real-time updates
    - Add referral earnings tracking and payout logic
    - Create referral analytics endpoints
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [x] 8.2 Build referral UI components
    - Create ReferralDashboard with earnings overview
    - Build referral link generation and sharing functionality
    - Implement ReferralTree visualization for multi-level tracking
    - Add real-time commission update notifications
    - Create referral performance analytics display
    - _Requirements: 6.4, 8.2_

  - [ ] 8.3 Write property tests for referral system
    - **Property 26: Referral link generation creates unique codes**
    - **Property 27: Referral code signups record relationships**
    - **Property 28: Referred user purchases calculate and award commissions**
    - **Property 29: Commission earnings update referrer in real-time**
    - **Property 30: Multi-level referral tracking works across chains**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

- [x] 9. Real-time Notifications System Implementation
  - [x] 9.1 Set up Supabase Realtime subscriptions
    - Configure real-time listeners for balance changes
    - Implement transaction status update broadcasting
    - Set up escrow status change notifications
    - Add referral and commission update subscriptions
    - Handle connection reliability and auto-reconnection
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 9.2 Build notification UI components
    - Create toast notification system for real-time updates
    - Implement notification center with history
    - Add real-time status indicators throughout app
    - Handle notification queuing for offline scenarios
    - Build notification preferences management
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 9.3 Write property tests for notifications
    - **Property 31: Balance changes broadcast to all user sessions**
    - **Property 32: New referrals notify referrer immediately**
    - **Property 33: Escrow status changes update both buyer and seller**
    - **Property 34: Connection maintains reliability with auto-reconnection**
    - **Property 35: Failed notifications queue for retry**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

- [-] 10. Cryptocurrency Integration Implementation
  - [x] 10.1 Implement crypto swap backend
    - Integrate with external crypto APIs for rate fetching
    - Build exchange rate caching system
    - Implement swap execution with error handling
    - Add crypto swap transaction recording
    - Handle external API failures gracefully
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 10.2 Create crypto swap UI
    - Build swap interface with real-time rate display
    - Implement swap amount calculation and validation
    - Add swap confirmation flow with rate locking
    - Create swap history display
    - Handle swap error states and retry logic
    - _Requirements: 7.1, 7.2_

  - [ ] 10.3 Write property tests for crypto integration
    - **Property 36: Crypto swap initiation fetches current exchange rates**
    - **Property 37: Swap confirmation executes trade via external API**
    - **Property 38: Completed swaps update user balance accordingly**
    - **Property 39: Swap history stores for user reference**
    - **Property 40: External API failures return error without affecting balance**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

- [-] 11. Progressive Web App Features Implementation
  - [x] 11.1 Configure PWA manifest and service worker
    - Create comprehensive web app manifest with icons and metadata
    - Implement service worker for offline functionality
    - Set up resource caching strategies for essential app resources
    - Add install prompt handling and PWA installation flow
    - Configure background sync for offline actions
    - _Requirements: 9.1, 9.2, 9.4, 9.5_

  - [x] 11.2 Implement offline functionality
    - Add offline state detection and UI indicators
    - Implement action queuing for offline scenarios
    - Build sync mechanism for network connectivity return
    - Handle offline balance display with cached data
    - Add offline transaction retry logic
    - _Requirements: 2.5, 9.3, 9.5_

  - [ ]* 11.3 Write property tests for PWA features
    - **Property 41: Essential resources cache for offline access**
    - **Property 42: Network return syncs pending actions**
    - **Validates: Requirements 9.4, 9.5**

- [x] 12. Security and Validation Implementation
  - [x] 12.1 Implement comprehensive input validation
    - Add Pydantic models for all API endpoints with validation
    - Implement frontend form validation with error handling
    - Add SQL injection prevention and input sanitization
    - Implement rate limiting on sensitive endpoints
    - Add CSRF protection and security headers
    - _Requirements: 10.4, 10.5_

  - [x] 12.2 Secure sensitive data handling
    - Implement secure PIN hashing for escrow
    - Add JWT token secure storage and rotation
    - Configure secure environment variable management
    - Add comprehensive audit logging for transactions
    - _Requirements: 4.2, 10.1, 10.3_

  - [ ]* 12.3 Write property tests for security
    - **Property 43: Row-level security policies enforce on all sensitive data**
    - **Property 44: PIN creation uses secure hashing algorithms**
    - **Property 45: Input validation prevents injection attacks**
    - **Property 46: Rate limiting enforces on sensitive endpoints**
    - **Validates: Requirements 10.2, 10.3, 10.4, 10.5**

- [x] 13. External Service Integration
  - [x] 13.1 Set up SMS provider integration
    - Configure Twilio for SMS sending and OTP delivery
    - Implement SMS invitation system for unregistered users
    - Add SMS notification for critical events
    - Handle SMS delivery failures and retry mechanisms
    - _Requirements: 1.1, 3.2_

  - [x] 13.2 Finalize API integration and documentation
    - Complete all FastAPI endpoint implementations
    - Add comprehensive error handling and logging
    - Implement API documentation with OpenAPI/Swagger
    - Add health check and monitoring endpoints
    - Configure production-ready CORS and security settings
    - _Requirements: All backend functionality_

- [-] 14. Testing and Quality Assurance
  - [x] 14.1 Write comprehensive unit tests
    - Test wallet operations and balance management
    - Test escrow creation, PIN handling, and release logic
    - Test authentication and authorization flows
    - Test referral calculation and tracking
    - Test crypto swap functionality and error handling
    - _Requirements: All core functionality validation_

  - [x] 14.2 Write integration tests
    - Test end-to-end user registration and wallet creation
    - Test complete P2P transfer flows with balance verification
    - Test marketplace purchase with escrow protection
    - Test real-time notification delivery
    - Test PWA offline functionality and sync
    - _Requirements: All integrated functionality validation_

- [x] 15. Deployment and Production Setup
  - [x] 15.1 Configure production environment
    - Set up production Supabase project with scaling
    - Configure environment variables and secrets management
    - Set up production database with backups
    - Configure CDN for frontend assets
    - Set up monitoring and logging infrastructure
    - _Requirements: All requirements for production deployment_

  - [x] 15.2 Deploy applications
    - Deploy frontend to Vercel/Netlify with PWA support
    - Deploy FastAPI backend to cloud provider
    - Configure custom domain and SSL certificates
    - Set up CI/CD pipeline for automated deployments
    - Configure production monitoring and alerts
    - _Requirements: All requirements for live system operation_

- [-] 16. Final System Validation
  - [x] 16.1 End-to-end system testing
    - Test complete user journeys from signup to purchase
    - Verify all real-time features work across sessions
    - Test PWA installation and offline functionality
    - Validate security measures and data protection
    - Test system performance under load
    - _Requirements: All requirements comprehensive validation_

  - [-] 16.2 Performance optimization and launch preparation
    - Optimize bundle sizes and loading times
    - Implement lazy loading for non-critical components
    - Optimize database queries and indexing
    - Test real-time performance and connection reliability
    - Prepare launch documentation and user guides
    - _Requirements: 2.2, 8.4, 9.4_

## Notes

- Tasks marked with `*` are optional property-based tests that can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties across all inputs
- Unit tests validate specific examples and edge cases
- The implementation follows the three-tier architecture specified in the design
- Real-time functionality is integrated throughout development
- Security considerations are embedded in relevant tasks
- Tasks build incrementally with clear dependencies
- Focus on Nigerian mobile web users with lightweight UI and fast performance