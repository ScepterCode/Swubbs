# Design Document

## Overview

Swubs is a progressive web application (PWA) that provides a unified lifestyle super wallet experience through a modern web stack. The system architecture follows a three-tier pattern with a React TypeScript frontend, FastAPI Python backend, and Supabase as the Backend-as-a-Service (BaaS) platform.

The design prioritizes real-time user experience, security, and scalability while maintaining cost-effectiveness through Supabase's managed services. The application supports secure P2P transfers, escrow-protected marketplace transactions, viral referral systems, and cryptocurrency integration.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        PWA[React PWA<br/>TypeScript + Tailwind]
        SW[Service Worker<br/>Offline Support]
    end
    
    subgraph "API Layer"
        API[FastAPI Backend<br/>Python]
        Auth[JWT Middleware]
    end
    
    subgraph "Supabase BaaS"
        DB[(PostgreSQL<br/>Database)]
        RT[Realtime Engine]
        SA[Supabase Auth]
        ST[Storage]
    end
    
    subgraph "External Services"
        SMS[SMS Provider<br/>Twilio]
        CRYPTO[Crypto APIs<br/>Quidax/Binance]
    end
    
    PWA --> API
    PWA --> SA
    PWA --> RT
    API --> DB
    API --> SMS
    API --> CRYPTO
    SW --> PWA
```

### Technology Stack

**Frontend:**
- React 19 with TypeScript for type safety and modern React features
- Vite for fast development and optimized builds
- Tailwind CSS v4 for utility-first styling and small bundle sizes
- TanStack Query for server state management and caching
- Zustand for client state management
- React Router v7 for navigation
- Supabase JS client for direct database access and real-time subscriptions

**Backend:**
- FastAPI for high-performance API development with automatic OpenAPI documentation
- Pydantic for data validation and serialization
- Supabase Python client for database operations
- JWT authentication middleware for secure API access
- SQLModel for type-safe database queries (optional)

**Database & Services:**
- Supabase PostgreSQL with Row Level Security (RLS) policies
- Supabase Realtime for live data synchronization
- Supabase Auth for user management and JWT tokens
- Supabase Storage for file uploads (product images)

## Components and Interfaces

### Frontend Components

**Authentication Module**
- `AuthProvider`: Context provider for authentication state
- `LoginForm`: Phone/email login with OTP verification
- `SignupForm`: User registration with phone verification
- `ProtectedRoute`: Route guard for authenticated users

**Wallet Module**
- `WalletDashboard`: Real-time balance display and transaction history
- `TransferForm`: P2P transfer interface with phone number lookup
- `TransactionList`: Paginated transaction history with real-time updates

**Marketplace Module**
- `ProductGrid`: Responsive product listing with infinite scroll
- `ProductCard`: Individual product display with purchase actions
- `PurchaseModal`: Escrow transaction initiation
- `OrderTracker`: Real-time order status updates

**Referral Module**
- `ReferralDashboard`: Earnings overview and referral link generation
- `ReferralTree`: Multi-level referral visualization
- `CommissionTracker`: Real-time commission updates

### Backend API Endpoints

**Authentication Endpoints**
```python
POST /auth/verify-token  # Verify Supabase JWT
GET /auth/profile       # Get user profile
```

**Wallet Endpoints**
```python
GET /wallet/balance     # Get current balance
POST /wallet/transfer   # Initiate P2P transfer
GET /wallet/history     # Transaction history
```

**Escrow Endpoints**
```python
POST /escrow/create     # Create escrow transaction
POST /escrow/release    # Release escrowed funds
GET /escrow/status/{id} # Get escrow status
```

**Marketplace Endpoints**
```python
GET /marketplace/products    # List products
POST /marketplace/purchase   # Initiate purchase
GET /marketplace/orders      # User orders
```

**Referral Endpoints**
```python
POST /referrals/generate     # Generate referral code
GET /referrals/earnings      # Get commission earnings
GET /referrals/tree          # Get referral tree
```

### Database Schema

**Core Tables**
```sql
-- User profiles linked to Supabase Auth
profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id),
    phone text UNIQUE,
    wallet_id text UNIQUE, -- Same as phone
    role user_role DEFAULT 'buyer',
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Token balances with real-time updates
balances (
    user_id uuid PRIMARY KEY REFERENCES profiles(id),
    amount numeric(15,2) DEFAULT 0 CHECK (amount >= 0),
    updated_at timestamptz DEFAULT now()
);

-- All financial transactions
transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type transaction_type NOT NULL,
    from_user_id uuid REFERENCES profiles(id),
    to_user_id uuid REFERENCES profiles(id),
    amount numeric(15,2) NOT NULL CHECK (amount > 0),
    status transaction_status DEFAULT 'pending',
    metadata jsonb,
    created_at timestamptz DEFAULT now()
);

-- Escrow transactions
escrows (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id uuid REFERENCES transactions(id),
    buyer_id uuid REFERENCES profiles(id),
    seller_id uuid REFERENCES profiles(id),
    amount numeric(15,2) NOT NULL,
    pin_hash text,
    status escrow_status DEFAULT 'locked',
    expires_at timestamptz,
    created_at timestamptz DEFAULT now()
);

-- Referral relationships
referrals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    referrer_id uuid REFERENCES profiles(id),
    referred_id uuid REFERENCES profiles(id),
    referral_code text UNIQUE,
    level integer DEFAULT 1,
    commission_rate numeric(5,4) DEFAULT 0.05,
    created_at timestamptz DEFAULT now()
);

-- Commission earnings
commissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    referrer_id uuid REFERENCES profiles(id),
    referred_id uuid REFERENCES profiles(id),
    transaction_id uuid REFERENCES transactions(id),
    amount numeric(15,2) NOT NULL,
    level integer,
    created_at timestamptz DEFAULT now()
);
```

## Data Models

### TypeScript Interfaces

```typescript
interface User {
  id: string;
  phone: string;
  walletId: string;
  role: 'buyer' | 'seller' | 'affiliate' | 'admin';
  createdAt: string;
  updatedAt: string;
}

interface Balance {
  userId: string;
  amount: number;
  updatedAt: string;
}

interface Transaction {
  id: string;
  type: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
  fromUserId?: string;
  toUserId?: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  metadata?: Record<string, any>;
  createdAt: string;
}

interface Escrow {
  id: string;
  transactionId: string;
  buyerId: string;
  sellerId: string;
  amount: number;
  pinHash?: string;
  status: 'locked' | 'released' | 'expired' | 'disputed';
  expiresAt: string;
  createdAt: string;
}

interface Referral {
  id: string;
  referrerId: string;
  referredId: string;
  referralCode: string;
  level: number;
  commissionRate: number;
  createdAt: string;
}
```

### Python Models

```python
from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime
from decimal import Decimal

class UserProfile(BaseModel):
    id: str
    phone: str
    wallet_id: str
    role: Literal['buyer', 'seller', 'affiliate', 'admin'] = 'buyer'
    created_at: datetime
    updated_at: datetime

class TransferRequest(BaseModel):
    to_phone: str = Field(..., regex=r'^\+234\d{10}$')
    amount: Decimal = Field(..., gt=0, decimal_places=2)
    description: Optional[str] = None

class EscrowCreate(BaseModel):
    buyer_id: str
    seller_id: str
    amount: Decimal = Field(..., gt=0, decimal_places=2)
    product_id: str
    expires_in_hours: int = Field(default=72, ge=1, le=168)

class EscrowRelease(BaseModel):
    escrow_id: str
    pin: str = Field(..., min_length=4, max_length=8)
```

Now I need to use the prework tool to analyze the acceptance criteria before writing the Correctness Properties section:

<function_calls>
<invoke name="prework">
<parameter name="featureName">swubs-web-app