// Core user types
export interface User {
  id: string;
  phone: string;
  walletId: string;
  role: 'buyer' | 'seller' | 'affiliate' | 'admin';
  createdAt: string;
  updatedAt: string;
}

// Wallet and transaction types
export interface Balance {
  userId: string;
  amount: number;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  type: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
  fromUserId?: string;
  toUserId?: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// Escrow types
export interface Escrow {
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

// Referral types
export interface Referral {
  id: string;
  referrerId: string;
  referredId: string;
  referralCode: string;
  level: number;
  commissionRate: number;
  createdAt: string;
}

export interface Commission {
  id: string;
  referrerId: string;
  referredId: string;
  transactionId: string;
  amount: number;
  level: number;
  createdAt: string;
}

export interface ReferralStats {
  totalReferrals: number;
  directReferrals: number;
  totalCommissions: number;
  thisMonthCommissions: number;
  activeReferrals: number;
}

export interface ReferralEarnings {
  level1Earnings: number;
  level2Earnings: number;
  level3Earnings: number;
  totalEarnings: number;
  pendingPayouts: number;
}

export interface ReferralTreeNode {
  level: number;
  referrerId: string;
  referredId: string;
  referralCode: string;
  createdAt: string;
  totalCommissions: number;
  userPhone?: string;
  userRole?: string;
}

export interface ReferralAnalytics {
  period: string;
  newReferrals: number;
  activeReferrals: number;
  commissionEarned: number;
  conversionRate: number;
  topPerformers: Array<{
    userId: string;
    phone?: string;
    commissions: number;
    referrals: number;
  }>;
}

export interface ReferralCodeRequest {
  customCode?: string;
}

export interface ReferralCodeResponse {
  referralCode: string;
  referralLink: string;
  createdAt: string;
}

export interface ReferralDashboardData {
  stats: ReferralStats;
  earnings: ReferralEarnings;
  analytics: ReferralAnalytics;
  referralCode?: string;
  referralLink?: string;
  recentCommissions: Commission[];
}

export interface ReferralState {
  dashboardData: ReferralDashboardData | null;
  referralTree: ReferralTreeNode[];
  commissionHistory: Commission[];
  isLoading: boolean;
  error: string | null;
  currentPage: number;
  hasMoreCommissions: boolean;
  totalCommissionCount: number;
}

// API response types
export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
}

export interface ApiError {
  message: string;
  code?: string;
  details?: Record<string, unknown>;
}

// Form types
export interface LoginFormData {
  phone?: string;
  email?: string;
  password?: string;
}

export interface TransferFormData {
  toPhone: string;
  amount: number;
  description?: string;
}

// Wallet specific types
export interface WalletState {
  balance: Balance | null;
  transactions: Transaction[];
  isLoading: boolean;
  error: string | null;
  lastSyncAt: string | null;
  isOffline: boolean;
}

export interface TransactionHistoryResponse {
  transactions: Transaction[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasNext: boolean;
}

export interface TransactionFilter {
  transactionType?: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
  status?: 'pending' | 'completed' | 'failed' | 'cancelled';
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

// PWA types
export interface PWAInstallPrompt {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Marketplace types
export interface Product {
  id: string;
  sellerId: string;
  name: string;
  description?: string;
  price: number;
  category?: string;
  subBrand?: string;
  imageUrls: string[];
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCreate {
  name: string;
  description?: string;
  price: number;
  category?: string;
  subBrand?: string;
  imageUrls?: string[];
}

export interface ProductUpdate {
  name?: string;
  description?: string;
  price?: number;
  category?: string;
  subBrand?: string;
  imageUrls?: string[];
  isAvailable?: boolean;
}

export interface ProductFilter {
  category?: string;
  subBrand?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sellerId?: string;
  isAvailable?: boolean;
}

export interface ProductListResponse {
  products: Product[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasNext: boolean;
}

export interface PurchaseRequest {
  productId: string;
  useEscrow?: boolean;
  buyerNotes?: string;
}

export interface PurchaseResponse {
  transactionId: string;
  escrowId?: string;
  product: Product;
  totalAmount: number;
  status: string;
  message: string;
}

export interface MarketplaceState {
  products: Product[];
  categories: string[];
  subBrands: string[];
  isLoading: boolean;
  error: string | null;
  currentPage: number;
  totalCount: number;
  hasNext: boolean;
  filters: ProductFilter;
}

// Re-export notification types
export * from './notifications';