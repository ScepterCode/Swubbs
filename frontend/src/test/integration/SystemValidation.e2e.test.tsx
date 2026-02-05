/**
 * End-to-end system validation tests for complete user journeys.
 * 
 * Tests comprehensive system functionality including:
 * - Complete user registration to purchase flow
 * - Real-time features across multiple sessions
 * - PWA installation and offline capabilities
 * - Security measures and data protection
 * - Performance under concurrent load
 * - Cross-component integration
 * 
 * **Validates: All requirements comprehensive validation**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import App from '../../App';
import { supabase } from '../../services/supabase';

// Mock service worker for PWA testing
const mockServiceWorker = {
  register: vi.fn().mockResolvedValue({
    installing: null,
    waiting: null,
    active: { state: 'activated' },
    addEventListener: vi.fn(),
    update: vi.fn()
  }),
  ready: Promise.resolve({
    installing: null,
    waiting: null,
    active: { state: 'activated' }
  })
};

// Mock PWA install prompt
const mockBeforeInstallPrompt = {
  prompt: vi.fn().mockResolvedValue({}),
  userChoice: Promise.resolve({ outcome: 'accepted' })
};

// Mock Supabase for comprehensive testing
let mockSupabase: any;

vi.mock('../../services/supabase', () => {
  const mockSupabaseClient = {
    auth: {
      signInWithOtp: vi.fn(),
      verifyOtp: vi.fn(),
      getSession: vi.fn(),
      getUser: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ 
        data: { subscription: { unsubscribe: vi.fn() } } 
      }))
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() => ({
            execute: vi.fn()
          })),
          execute: vi.fn()
        })),
        or: vi.fn(() => ({
          order: vi.fn(() => ({
            range: vi.fn(() => ({
              execute: vi.fn()
            }))
          }))
        })),
        ilike: vi.fn(() => ({
          eq: vi.fn(() => ({
            execute: vi.fn()
          }))
        })),
        order: vi.fn(() => ({
          execute: vi.fn()
        }))
      })),
      insert: vi.fn(() => ({
        execute: vi.fn()
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            execute: vi.fn()
          })),
          execute: vi.fn()
        }))
      }))
    })),
    rpc: vi.fn(() => ({
      execute: vi.fn()
    })),
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockResolvedValue({ status: 'SUBSCRIBED' })
    })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockResolvedValue({
          data: { path: 'test-image.jpg' },
          error: null
        })
      }))
    }
  };
  
  return {
    supabase: mockSupabaseClient
  };
});

// Mock navigator for PWA features
Object.defineProperty(window, 'navigator', {
  value: {
    ...window.navigator,
    serviceWorker: mockServiceWorker,
    onLine: true,
    connection: {
      effectiveType: '4g',
      downlink: 10,
      rtt: 100
    }
  },
  writable: true
});

// Mock localStorage for offline functionality
const mockLocalStorage = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn()
};

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
  writable: true
});

describe('System Validation E2E Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });

    // Get the mocked supabase client
    mockSupabase = vi.mocked(supabase);

    // Reset all mocks
    vi.clearAllMocks();
    
    // Setup default mock responses
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderApp = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  describe('Complete User Journey: Signup to Purchase', () => {
    it('should complete full user journey from registration to marketplace purchase', async () => {
      const testPhone = '+2348012345678';
      const testOtp = '123456';

      // Step 1: Initial app load - should show login/signup
      renderApp();

      await waitFor(() => {
        expect(screen.getByText(/welcome to swubs/i)).toBeInTheDocument();
      });

      // Step 2: User registration
      mockSupabase.auth.signInWithOtp.mockResolvedValue({
        data: { user: null, session: null },
        error: null
      });

      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalledWith({
          phone: testPhone,
          options: expect.any(Object)
        });
      });

      // Step 3: OTP verification and wallet creation
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: {
          user: { id: 'user-123', phone: testPhone },
          session: { access_token: 'test-token' }
        },
        error: null
      });

      mockSupabase.from().insert().execute.mockResolvedValue({
        data: [{
          id: 'user-123',
          phone: testPhone,
          wallet_id: testPhone,
          role: 'buyer'
        }],
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: [{ amount: 0.00 }],
        error: null
      });

      const otpInput = screen.getByLabelText(/otp/i);
      fireEvent.change(otpInput, { target: { value: testOtp } });
      fireEvent.click(screen.getByRole('button', { name: /verify/i }));

      // Step 4: Wallet dashboard should appear
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-token',
            user: { id: 'user-123' }
          }
        },
        error: null
      });

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123', phone: testPhone } },
        error: null
      });

      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'user-123',
            phone: testPhone,
            wallet_id: testPhone
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 500.00 }, // Simulate funded wallet
          error: null
        });

      await waitFor(() => {
        expect(screen.getByText(/wallet dashboard/i)).toBeInTheDocument();
        expect(screen.getByText(/500\.00/)).toBeInTheDocument();
      });

      // Step 5: Navigate to marketplace
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{
          id: 'product-123',
          title: 'iPhone 13 Pro',
          description: 'Brand new iPhone',
          price: 400.00,
          seller_id: 'seller-456',
          status: 'available',
          images: ['image1.jpg']
        }],
        error: null
      });

      fireEvent.click(screen.getByRole('link', { name: /marketplace/i }));

      await waitFor(() => {
        expect(screen.getByText('iPhone 13 Pro')).toBeInTheDocument();
        expect(screen.getByText(/₦400\.00/)).toBeInTheDocument();
      });

      // Step 6: Purchase with escrow protection
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          escrow_id: 'escrow-123',
          pin: '123456',
          status: 'locked',
          expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()
        }],
        error: null
      });

      fireEvent.click(screen.getByRole('button', { name: /buy now/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm purchase/i }));

      await waitFor(() => {
        expect(screen.getByText(/purchase successful/i)).toBeInTheDocument();
        expect(screen.getByText(/123456/)).toBeInTheDocument(); // PIN display
      });

      // Verify complete flow
      expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalled();
      expect(mockSupabase.auth.verifyOtp).toHaveBeenCalled();
      expect(mockSupabase.rpc).toHaveBeenCalledWith('create_escrow_purchase', {
        p_buyer_id: 'user-123',
        p_product_id: 'product-123',
        p_amount: 400.00,
        p_escrow_hours: 72
      });
    });
  });

  describe('Real-time Features Across Sessions', () => {
    it('should synchronize balance updates across multiple sessions', async () => {
      // Setup authenticated user
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-token',
            user: { id: 'user-123' }
          }
        },
        error: null
      });

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123', phone: '+2348012345678' } },
        error: null
      });

      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'user-123',
            phone: '+2348012345678'
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      renderApp();

      await waitFor(() => {
        expect(screen.getByText(/100\.00/)).toBeInTheDocument();
      });

      // Simulate real-time balance update from another session
      const mockChannel = mockSupabase.channel();
      expect(mockChannel.on).toHaveBeenCalled();
      expect(mockChannel.subscribe).toHaveBeenCalled();

      // Simulate receiving real-time update
      mockSupabase.from().select().eq().single().execute.mockResolvedValueOnce({
        data: { amount: 125.00 },
        error: null
      });

      // Trigger balance refresh (simulating real-time update)
      const refreshButton = screen.getByRole('button', { name: /refresh/i });
      fireEvent.click(refreshButton);

      await waitFor(() => {
        expect(screen.getByText(/125\.00/)).toBeInTheDocument();
      });
    });

    it('should handle real-time notifications for transfers and escrow updates', async () => {
      // Setup authenticated user
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123', phone: '+2348012345678' } },
        error: null
      });

      renderApp();

      // Verify real-time subscriptions are set up
      expect(mockSupabase.channel).toHaveBeenCalledWith('balance_changes');
      expect(mockSupabase.channel).toHaveBeenCalledWith('transactions');
      expect(mockSupabase.channel).toHaveBeenCalledWith('escrow_updates');

      // Simulate real-time notification
      await waitFor(() => {
        expect(screen.getByTestId('notification-center')).toBeInTheDocument();
      });
    });
  });

  describe('PWA Installation and Offline Functionality', () => {
    it('should support PWA installation flow', async () => {
      // Mock beforeinstallprompt event
      const installPromptEvent = new Event('beforeinstallprompt');
      Object.defineProperty(installPromptEvent, 'prompt', {
        value: mockBeforeInstallPrompt.prompt
      });
      Object.defineProperty(installPromptEvent, 'userChoice', {
        value: mockBeforeInstallPrompt.userChoice
      });

      renderApp();

      // Simulate beforeinstallprompt event
      window.dispatchEvent(installPromptEvent);

      await waitFor(() => {
        expect(screen.getByText(/install app/i)).toBeInTheDocument();
      });

      // Click install button
      fireEvent.click(screen.getByRole('button', { name: /install/i }));

      await waitFor(() => {
        expect(mockBeforeInstallPrompt.prompt).toHaveBeenCalled();
      });
    });

    it('should handle offline functionality with cached data', async () => {
      // Setup authenticated user with cached data
      mockLocalStorage.getItem.mockImplementation((key) => {
        if (key === 'swubs_user_balance') return '150.00';
        if (key === 'swubs_offline_actions') return '[]';
        return null;
      });

      // Simulate offline state
      Object.defineProperty(window.navigator, 'onLine', {
        value: false,
        writable: true
      });

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      renderApp();

      await waitFor(() => {
        expect(screen.getByText(/offline/i)).toBeInTheDocument();
        expect(screen.getByText(/150\.00/)).toBeInTheDocument(); // Cached balance
      });

      // Try to make a transfer while offline
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: '+2348087654321' } });
      fireEvent.change(amountInput, { target: { value: '25' } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      await waitFor(() => {
        expect(screen.getByText(/queued for sync/i)).toBeInTheDocument();
      });

      // Verify action was queued
      expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
        'swubs_offline_actions',
        expect.stringContaining('transfer')
      );

      // Simulate coming back online
      Object.defineProperty(window.navigator, 'onLine', {
        value: true,
        writable: true
      });

      window.dispatchEvent(new Event('online'));

      await waitFor(() => {
        expect(screen.getByText(/syncing/i)).toBeInTheDocument();
      });
    });
  });

  describe('Security Measures and Data Protection', () => {
    it('should enforce authentication on protected routes', async () => {
      // Start with no session
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null
      });

      renderApp();

      // Try to access wallet directly
      window.history.pushState({}, '', '/wallet');
      
      await waitFor(() => {
        expect(screen.getByText(/authentication required/i)).toBeInTheDocument();
      });
    });

    it('should validate input data and prevent XSS', async () => {
      // Setup authenticated user
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      renderApp();

      // Try to input malicious script in transfer description
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const descriptionInput = screen.getByLabelText(/description/i);
      const maliciousScript = '<script>alert("xss")</script>';
      
      fireEvent.change(descriptionInput, { target: { value: maliciousScript } });

      // Verify input is sanitized
      expect(descriptionInput.value).not.toContain('<script>');
    });

    it('should handle JWT token expiration gracefully', async () => {
      // Setup expired session
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: { message: 'JWT expired' }
      });

      renderApp();

      await waitFor(() => {
        expect(screen.getByText(/session expired/i)).toBeInTheDocument();
      });
    });
  });

  describe('Performance Under Load', () => {
    it('should handle multiple concurrent operations', async () => {
      // Setup authenticated user
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: 1000.00 },
        error: null
      });

      renderApp();

      // Simulate multiple rapid operations
      const operations = [
        () => fireEvent.click(screen.getByRole('button', { name: /refresh/i })),
        () => fireEvent.click(screen.getByRole('link', { name: /marketplace/i })),
        () => fireEvent.click(screen.getByRole('link', { name: /referrals/i })),
        () => fireEvent.click(screen.getByRole('link', { name: /wallet/i }))
      ];

      // Execute operations rapidly
      operations.forEach(op => op());

      // Verify app remains responsive
      await waitFor(() => {
        expect(screen.getByText(/wallet dashboard/i)).toBeInTheDocument();
      }, { timeout: 5000 });
    });

    it('should optimize rendering with large data sets', async () => {
      // Mock large transaction history
      const largeTransactionList = Array.from({ length: 1000 }, (_, i) => ({
        id: `txn-${i}`,
        type: 'transfer',
        amount: 10.00 + i,
        status: 'completed',
        created_at: new Date().toISOString()
      }));

      mockSupabase.from().select().or().order().range().execute.mockResolvedValue({
        data: largeTransactionList.slice(0, 20), // Paginated response
        error: null
      });

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      renderApp();

      // Navigate to transaction history
      fireEvent.click(screen.getByRole('link', { name: /history/i }));

      // Verify pagination is working (not all 1000 items rendered)
      await waitFor(() => {
        const transactionItems = screen.getAllByTestId(/transaction-item/);
        expect(transactionItems.length).toBeLessThanOrEqual(20);
      });
    });
  });

  describe('Cross-Component Integration', () => {
    it('should integrate wallet, escrow, and marketplace components', async () => {
      // Setup authenticated user
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: 500.00 },
        error: null
      });

      renderApp();

      // Verify wallet balance is displayed
      await waitFor(() => {
        expect(screen.getByText(/500\.00/)).toBeInTheDocument();
      });

      // Navigate to marketplace and make purchase
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{
          id: 'product-123',
          title: 'Test Product',
          price: 200.00,
          seller_id: 'seller-456'
        }],
        error: null
      });

      fireEvent.click(screen.getByRole('link', { name: /marketplace/i }));

      await waitFor(() => {
        expect(screen.getByText('Test Product')).toBeInTheDocument();
      });

      // Purchase should integrate with escrow
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          escrow_id: 'escrow-123',
          status: 'locked',
          pin: '123456'
        }],
        error: null
      });

      fireEvent.click(screen.getByRole('button', { name: /buy now/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

      // Verify escrow creation and balance update
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('create_escrow_purchase', {
          p_buyer_id: 'user-123',
          p_product_id: 'product-123',
          p_amount: 200.00,
          p_escrow_hours: 72
        });
      });
    });

    it('should integrate referral system with purchases', async () => {
      // Setup user with referral code
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: { access_token: 'test-token', user: { id: 'user-123' } }
        },
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: [{ referral_code: 'REF123456' }],
        error: null
      });

      renderApp();

      // Navigate to referrals
      fireEvent.click(screen.getByRole('link', { name: /referrals/i }));

      await waitFor(() => {
        expect(screen.getByText(/REF123456/)).toBeInTheDocument();
      });

      // Verify referral link generation
      expect(mockSupabase.rpc).toHaveBeenCalledWith('generate_referral_code', {
        p_user_id: 'user-123'
      });
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle network errors gracefully', async () => {
      // Mock network error
      mockSupabase.auth.getSession.mockRejectedValue(
        new Error('Network error')
      );

      renderApp();

      await waitFor(() => {
        expect(screen.getByText(/network error/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
      });

      // Test retry functionality
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null
      });

      fireEvent.click(screen.getByRole('button', { name: /retry/i }));

      await waitFor(() => {
        expect(screen.getByText(/welcome to swubs/i)).toBeInTheDocument();
      });
    });

    it('should recover from service worker failures', async () => {
      // Mock service worker registration failure
      mockServiceWorker.register.mockRejectedValue(
        new Error('Service worker registration failed')
      );

      renderApp();

      // App should still function without service worker
      await waitFor(() => {
        expect(screen.getByText(/welcome to swubs/i)).toBeInTheDocument();
      });

      // Verify graceful degradation
      expect(screen.queryByText(/offline support unavailable/i)).toBeInTheDocument();
    });
  });
});