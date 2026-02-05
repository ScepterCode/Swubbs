import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import WalletDashboard from '../WalletDashboard';

// Mock dependencies
vi.mock('../../../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: { id: 'test-user', phone: '+2348012345678' },
    userProfile: {
      id: 'test-user',
      phone: '+2348012345678',
      walletId: '+2348012345678',
      role: 'buyer',
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
    },
    session: { access_token: 'mock-token' },
    loading: false,
    signInWithPhone: vi.fn(),
    signInWithEmail: vi.fn(),
    signInWithOtp: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resendOtp: vi.fn(),
  }))
}));

vi.mock('../../../stores/walletStore', () => ({
  useWalletStore: vi.fn(() => ({
    balance: { userId: 'test-user', amount: 100.50, updatedAt: '2024-01-01T00:00:00Z' },
    transactions: [],
    isLoading: false,
    error: null,
    lastSyncAt: '2024-01-01T00:00:00Z',
    isOffline: false,
    fetchBalance: vi.fn(),
    fetchTransactionHistory: vi.fn(),
    transferTokens: vi.fn(),
    syncBalance: vi.fn(),
    subscribeToUpdates: vi.fn(() => () => {}),
    clearError: vi.fn(),
    setOfflineStatus: vi.fn(),
    setCachedBalance: vi.fn(),
    getCachedBalance: vi.fn(),
  }))
}));

vi.mock('../../../services/supabase', () => ({
  supabase: {
    auth: { getSession: vi.fn(), onAuthStateChange: vi.fn() },
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() })),
    removeChannel: vi.fn(),
  }
}));

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  );
};

describe('Wallet Balance Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render wallet dashboard', () => {
    render(
      <TestWrapper>
        <WalletDashboard />
      </TestWrapper>
    );
    
    expect(screen.getByText('Wallet Dashboard')).toBeInTheDocument();
  });
});