/**
 * Integration tests for end-to-end user registration and wallet creation.
 * 
 * Tests complete user onboarding flows including:
 * - Phone number registration with OTP verification
 * - Wallet initialization with zero balance
 * - Profile creation and authentication
 * - Real-time balance synchronization
 * - Error handling and validation
 * 
 * **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import LoginForm from '../../components/auth/LoginForm';
import SignupForm from '../../components/auth/SignupForm';
import WalletDashboard from '../../components/wallet/WalletDashboard';
import { authService } from '../../services/authService';

// Mock Supabase
const mockSupabase = {
  auth: {
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    getSession: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }))
  },
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          execute: vi.fn()
        }))
      }))
    })),
    insert: vi.fn(() => ({
      execute: vi.fn()
    }))
  })),
  rpc: vi.fn(() => ({
    execute: vi.fn()
  }))
};

vi.mock('../../services/supabase', () => ({
  supabase: mockSupabase
}));

describe('User Registration and Wallet Creation Integration', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });
    
    vi.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderWithProviders = (component: React.ReactElement) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {component}
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  describe('Phone Number Registration Flow', () => {
    it('should complete full registration flow from phone to wallet', async () => {
      // Arrange
      const testPhone = '+2348012345678';
      const testOtp = '123456';

      // Mock OTP request success
      mockSupabase.auth.signInWithOtp.mockResolvedValue({
        data: { user: null, session: null },
        error: null
      });

      // Mock OTP verification success
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: {
          user: { id: 'user-123', phone: testPhone },
          session: { access_token: 'test-token' }
        },
        error: null
      });

      // Mock profile creation
      mockSupabase.from().insert().execute.mockResolvedValue({
        data: [{
          id: 'user-123',
          phone: testPhone,
          wallet_id: testPhone,
          role: 'buyer'
        }],
        error: null
      });

      // Mock wallet initialization
      mockSupabase.rpc.mockResolvedValue({
        data: [{ amount: 0.00 }],
        error: null
      });

      renderWithProviders(<SignupForm />);

      // Step 1: Enter phone number
      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      
      const requestOtpButton = screen.getByRole('button', { name: /send otp/i });
      fireEvent.click(requestOtpButton);

      // Assert OTP was requested
      await waitFor(() => {
        expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalledWith({
          phone: testPhone,
          options: expect.any(Object)
        });
      });

      // Step 2: Enter OTP
      const otpInput = screen.getByLabelText(/otp/i);
      fireEvent.change(otpInput, { target: { value: testOtp } });
      
      const verifyButton = screen.getByRole('button', { name: /verify/i });
      fireEvent.click(verifyButton);

      // Assert OTP was verified and profile created
      await waitFor(() => {
        expect(mockSupabase.auth.verifyOtp).toHaveBeenCalledWith({
          phone: testPhone,
          token: testOtp,
          type: 'sms'
        });
      });

      // Step 3: Verify wallet initialization
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith(
          'initialize_user_wallet',
          { p_user_id: 'user-123' }
        );
      });
    });

    it('should handle invalid phone number validation', async () => {
      renderWithProviders(<SignupForm />);

      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: 'invalid-phone' } });
      
      const requestOtpButton = screen.getByRole('button', { name: /send otp/i });
      fireEvent.click(requestOtpButton);

      await waitFor(() => {
        expect(screen.getByText(/invalid phone number/i)).toBeInTheDocument();
      });

      expect(mockSupabase.auth.signInWithOtp).not.toHaveBeenCalled();
    });

    it('should handle OTP verification failure', async () => {
      const testPhone = '+2348012345678';
      
      // Mock OTP request success
      mockSupabase.auth.signInWithOtp.mockResolvedValue({
        data: { user: null, session: null },
        error: null
      });

      // Mock OTP verification failure
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: null,
        error: { message: 'Invalid OTP' }
      });

      renderWithProviders(<SignupForm />);

      // Request OTP
      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalled();
      });

      // Enter wrong OTP
      const otpInput = screen.getByLabelText(/otp/i);
      fireEvent.change(otpInput, { target: { value: '000000' } });
      fireEvent.click(screen.getByRole('button', { name: /verify/i }));

      await waitFor(() => {
        expect(screen.getByText(/invalid otp/i)).toBeInTheDocument();
      });
    });
  });

  describe('Wallet Initialization', () => {
    it('should create wallet with zero balance on registration', async () => {
      const testPhone = '+2348012345678';

      // Mock successful registration flow
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: {
          user: { id: 'user-123', phone: testPhone },
          session: { access_token: 'test-token' }
        },
        error: null
      });

      mockSupabase.from().insert().execute.mockResolvedValue({
        data: [{ id: 'user-123', phone: testPhone, wallet_id: testPhone }],
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: [{ amount: 0.00 }],
        error: null
      });

      // Mock authenticated session for wallet dashboard
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null
      });

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123', phone: testPhone } },
        error: null
      });

      // Mock balance query
      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: 0.00 },
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/0\.00/)).toBeInTheDocument();
      });
    });

    it('should handle wallet initialization failure gracefully', async () => {
      const testPhone = '+2348012345678';

      // Mock successful auth but failed wallet init
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: {
          user: { id: 'user-123', phone: testPhone },
          session: { access_token: 'test-token' }
        },
        error: null
      });

      mockSupabase.from().insert().execute.mockResolvedValue({
        data: [{ id: 'user-123', phone: testPhone }],
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Wallet initialization failed' }
      });

      renderWithProviders(<SignupForm />);

      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        const otpInput = screen.getByLabelText(/otp/i);
        fireEvent.change(otpInput, { target: { value: '123456' } });
        fireEvent.click(screen.getByRole('button', { name: /verify/i }));
      });

      await waitFor(() => {
        expect(screen.getByText(/wallet initialization failed/i)).toBeInTheDocument();
      });
    });
  });

  describe('Authentication State Management', () => {
    it('should maintain authentication state across page reloads', async () => {
      // Mock existing session
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-token',
            user: { id: 'user-123', phone: '+2348012345678' }
          }
        },
        error: null
      });

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123', phone: '+2348012345678' } },
        error: null
      });

      // Mock profile lookup
      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: {
          id: 'user-123',
          phone: '+2348012345678',
          wallet_id: '+2348012345678',
          role: 'buyer'
        },
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/wallet dashboard/i)).toBeInTheDocument();
      });
    });

    it('should redirect to login when session expires', async () => {
      // Mock expired session
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/authentication required/i)).toBeInTheDocument();
      });
    });
  });

  describe('Real-time Balance Synchronization', () => {
    it('should sync balance across multiple sessions', async () => {
      // Mock authenticated user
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

      // Mock profile and initial balance
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'user-123',
            phone: '+2348012345678',
            wallet_id: '+2348012345678'
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/100\.00/)).toBeInTheDocument();
      });

      // Simulate balance update from another session
      mockSupabase.from().select().eq().single().execute.mockResolvedValueOnce({
        data: { amount: 125.00 },
        error: null
      });

      // Trigger balance refresh
      const refreshButton = screen.getByRole('button', { name: /refresh/i });
      fireEvent.click(refreshButton);

      await waitFor(() => {
        expect(screen.getByText(/125\.00/)).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle network errors during registration', async () => {
      // Mock network error
      mockSupabase.auth.signInWithOtp.mockRejectedValue(
        new Error('Network error')
      );

      renderWithProviders(<SignupForm />);

      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: '+2348012345678' } });
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        expect(screen.getByText(/network error/i)).toBeInTheDocument();
      });
    });

    it('should provide retry mechanism for failed operations', async () => {
      const testPhone = '+2348012345678';

      // Mock initial failure then success
      mockSupabase.auth.signInWithOtp
        .mockRejectedValueOnce(new Error('Temporary failure'))
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: null
        });

      renderWithProviders(<SignupForm />);

      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        expect(screen.getByText(/temporary failure/i)).toBeInTheDocument();
      });

      // Retry
      const retryButton = screen.getByRole('button', { name: /retry/i });
      fireEvent.click(retryButton);

      await waitFor(() => {
        expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('User Profile Management', () => {
    it('should create user profile with correct role', async () => {
      const testPhone = '+2348012345678';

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
          role: 'seller'
        }],
        error: null
      });

      renderWithProviders(<SignupForm />);

      // Complete registration with seller role
      const phoneInput = screen.getByLabelText(/phone/i);
      fireEvent.change(phoneInput, { target: { value: testPhone } });
      
      const roleSelect = screen.getByLabelText(/role/i);
      fireEvent.change(roleSelect, { target: { value: 'seller' } });
      
      fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

      await waitFor(() => {
        const otpInput = screen.getByLabelText(/otp/i);
        fireEvent.change(otpInput, { target: { value: '123456' } });
        fireEvent.click(screen.getByRole('button', { name: /verify/i }));
      });

      await waitFor(() => {
        expect(mockSupabase.from().insert().execute).toHaveBeenCalledWith(
          expect.objectContaining({
            role: 'seller'
          })
        );
      });
    });
  });
});