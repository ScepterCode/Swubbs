/**
 * Integration tests for complete P2P transfer flows with balance verification.
 * 
 * Tests end-to-end transfer functionality including:
 * - Transfer initiation and validation
 * - Balance verification and atomic updates
 * - SMS invitations for unregistered users
 * - Transaction history recording
 * - Error handling and rollback scenarios
 * 
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import WalletDashboard from '../../components/wallet/WalletDashboard';
import TransferForm from '../../components/wallet/TransferForm';
import { walletService } from '../../services/walletService';

// Mock Supabase
const mockSupabase = {
  auth: {
    getSession: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }))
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
      }))
    })),
    insert: vi.fn(() => ({
      execute: vi.fn()
    })),
    update: vi.fn(() => ({
      eq: vi.fn(() => ({
        execute: vi.fn()
      }))
    }))
  })),
  rpc: vi.fn(() => ({
    execute: vi.fn()
  }))
};

// Mock SMS service
const mockSmsService = {
  sendInvitationSms: vi.fn()
};

vi.mock('../../services/supabase', () => ({
  supabase: mockSupabase
}));

vi.mock('../../services/smsService', () => mockSmsService);

describe('P2P Transfer Flow Integration', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });

    // Mock authenticated user
    mockSupabase.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'test-token',
          user: { id: 'sender-123' }
        }
      },
      error: null
    });

    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'sender-123', phone: '+2348012345678' } },
      error: null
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

  describe('Successful Transfer Between Registered Users', () => {
    it('should complete transfer with balance updates', async () => {
      const senderPhone = '+2348012345678';
      const recipientPhone = '+2348087654321';
      const transferAmount = 50.00;

      // Mock sender profile
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'sender-123',
            phone: senderPhone,
            wallet_id: senderPhone
          },
          error: null
        })
        // Mock sender balance (sufficient funds)
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      // Mock recipient lookup (registered user)
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{
          id: 'recipient-456',
          phone: recipientPhone,
          wallet_id: recipientPhone
        }],
        error: null
      });

      // Mock successful transfer execution
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          id: 'txn-123',
          type: 'transfer',
          from_user_id: 'sender-123',
          to_user_id: 'recipient-456',
          amount: transferAmount,
          status: 'completed',
          created_at: new Date().toISOString()
        }],
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/100\.00/)).toBeInTheDocument();
      });

      // Open transfer form
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));

      // Fill transfer form
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      const descriptionInput = screen.getByLabelText(/description/i);

      fireEvent.change(phoneInput, { target: { value: recipientPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });
      fireEvent.change(descriptionInput, { target: { value: 'Test transfer' } });

      // Submit transfer
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify transfer execution
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('execute_transfer', {
          p_from_user_id: 'sender-123',
          p_to_user_id: 'recipient-456',
          p_amount: transferAmount,
          p_description: 'Test transfer'
        });
      });

      // Verify success message
      await waitFor(() => {
        expect(screen.getByText(/transfer completed/i)).toBeInTheDocument();
      });
    });

    it('should prevent transfer with insufficient balance', async () => {
      const recipientPhone = '+2348087654321';
      const transferAmount = 150.00; // More than available balance

      // Mock sender balance (insufficient funds)
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'sender-123',
            phone: '+2348012345678'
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

      // Open transfer form
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));

      // Fill transfer form with amount exceeding balance
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);

      fireEvent.change(phoneInput, { target: { value: recipientPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });

      // Submit transfer
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify error message
      await waitFor(() => {
        expect(screen.getByText(/insufficient balance/i)).toBeInTheDocument();
      });

      // Verify transfer was not executed
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe('Transfer to Unregistered Users', () => {
    it('should send SMS invitation for unregistered recipient', async () => {
      const senderPhone = '+2348012345678';
      const unregisteredPhone = '+2348099999999';
      const transferAmount = 25.00;

      // Mock sender profile and balance
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: {
            id: 'sender-123',
            phone: senderPhone,
            wallet_id: senderPhone
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      // Mock recipient lookup (user not found)
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [],
        error: null
      });

      // Mock SMS service
      mockSmsService.sendInvitationSms.mockResolvedValue({
        message_id: 'sms-123',
        status: 'sent'
      });

      // Mock pending transfer creation
      mockSupabase.from().insert().execute.mockResolvedValue({
        data: [{
          id: 'pending-txn-123',
          type: 'transfer',
          from_user_id: 'sender-123',
          to_phone: unregisteredPhone,
          amount: transferAmount,
          status: 'pending_registration',
          created_at: new Date().toISOString()
        }],
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/100\.00/)).toBeInTheDocument();
      });

      // Open transfer form
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));

      // Fill transfer form
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);

      fireEvent.change(phoneInput, { target: { value: unregisteredPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });

      // Submit transfer
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify SMS invitation was sent
      await waitFor(() => {
        expect(mockSmsService.sendInvitationSms).toHaveBeenCalledWith({
          phone: unregisteredPhone,
          sender_name: expect.any(String),
          amount: transferAmount
        });
      });

      // Verify success message mentions invitation
      await waitFor(() => {
        expect(screen.getByText(/invitation sent/i)).toBeInTheDocument();
      });
    });

    it('should handle SMS sending failure gracefully', async () => {
      const unregisteredPhone = '+2348099999999';
      const transferAmount = 25.00;

      // Mock sender setup
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: { id: 'sender-123', phone: '+2348012345678' },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      // Mock recipient not found
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [],
        error: null
      });

      // Mock SMS service failure
      mockSmsService.sendInvitationSms.mockRejectedValue(
        new Error('SMS service unavailable')
      );

      renderWithProviders(<WalletDashboard />);

      // Complete transfer form
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: unregisteredPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify error handling
      await waitFor(() => {
        expect(screen.getByText(/sms.*failed/i)).toBeInTheDocument();
      });
    });
  });

  describe('Transaction History Recording', () => {
    it('should record completed transfers in transaction history', async () => {
      const recipientPhone = '+2348087654321';
      const transferAmount = 30.00;

      // Mock successful transfer
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: { id: 'sender-123', phone: '+2348012345678' },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{ id: 'recipient-456', phone: recipientPhone }],
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: [{
          id: 'txn-123',
          type: 'transfer',
          from_user_id: 'sender-123',
          to_user_id: 'recipient-456',
          amount: transferAmount,
          status: 'completed',
          created_at: new Date().toISOString()
        }],
        error: null
      });

      // Mock transaction history query
      mockSupabase.from().select().or().order().range().execute.mockResolvedValue({
        data: [{
          id: 'txn-123',
          type: 'transfer',
          amount: transferAmount,
          status: 'completed',
          created_at: new Date().toISOString(),
          from_user_id: 'sender-123',
          to_user_id: 'recipient-456'
        }],
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      // Complete transfer
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: recipientPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Wait for transfer completion
      await waitFor(() => {
        expect(screen.getByText(/transfer completed/i)).toBeInTheDocument();
      });

      // Verify transaction appears in history
      await waitFor(() => {
        expect(screen.getByText(/30\.00/)).toBeInTheDocument();
        expect(screen.getByText(/completed/i)).toBeInTheDocument();
      });
    });
  });

  describe('Atomic Balance Updates', () => {
    it('should update both sender and recipient balances atomically', async () => {
      const recipientPhone = '+2348087654321';
      const transferAmount = 40.00;
      const initialSenderBalance = 100.00;
      const expectedSenderBalance = initialSenderBalance - transferAmount;

      // Mock atomic transfer execution
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          id: 'txn-123',
          status: 'completed',
          sender_new_balance: expectedSenderBalance,
          recipient_new_balance: 40.00
        }],
        error: null
      });

      // Mock updated balance query
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: { id: 'sender-123', phone: '+2348012345678' },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: initialSenderBalance },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: expectedSenderBalance },
          error: null
        });

      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{ id: 'recipient-456', phone: recipientPhone }],
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      // Verify initial balance
      await waitFor(() => {
        expect(screen.getByText(/100\.00/)).toBeInTheDocument();
      });

      // Complete transfer
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: recipientPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify atomic transfer was called
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('execute_transfer', {
          p_from_user_id: 'sender-123',
          p_to_user_id: 'recipient-456',
          p_amount: transferAmount,
          p_description: undefined
        });
      });

      // Verify balance was updated
      await waitFor(() => {
        expect(screen.getByText(/60\.00/)).toBeInTheDocument();
      });
    });

    it('should rollback on transfer failure', async () => {
      const recipientPhone = '+2348087654321';
      const transferAmount = 50.00;

      // Mock transfer failure
      mockSupabase.from().select().eq().single().execute
        .mockResolvedValueOnce({
          data: { id: 'sender-123', phone: '+2348012345678' },
          error: null
        })
        .mockResolvedValueOnce({
          data: { amount: 100.00 },
          error: null
        });

      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [{ id: 'recipient-456', phone: recipientPhone }],
        error: null
      });

      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Database constraint violation' }
      });

      renderWithProviders(<WalletDashboard />);

      // Complete transfer form
      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: recipientPhone } });
      fireEvent.change(amountInput, { target: { value: transferAmount.toString() } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      // Verify error handling
      await waitFor(() => {
        expect(screen.getByText(/transfer failed/i)).toBeInTheDocument();
      });

      // Verify balance remains unchanged
      expect(screen.getByText(/100\.00/)).toBeInTheDocument();
    });
  });

  describe('Transfer Validation', () => {
    it('should prevent transfer to self', async () => {
      const senderPhone = '+2348012345678';

      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: {
          id: 'sender-123',
          phone: senderPhone,
          wallet_id: senderPhone
        },
        error: null
      });

      renderWithProviders(<WalletDashboard />);

      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: senderPhone } });
      fireEvent.change(amountInput, { target: { value: '25' } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      await waitFor(() => {
        expect(screen.getByText(/cannot transfer to yourself/i)).toBeInTheDocument();
      });
    });

    it('should validate minimum transfer amount', async () => {
      renderWithProviders(<WalletDashboard />);

      fireEvent.click(screen.getByRole('button', { name: /send tokens/i }));
      
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      
      fireEvent.change(phoneInput, { target: { value: '+2348087654321' } });
      fireEvent.change(amountInput, { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));

      await waitFor(() => {
        expect(screen.getByText(/amount must be greater than zero/i)).toBeInTheDocument();
      });
    });
  });
});