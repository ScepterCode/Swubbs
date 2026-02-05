/**
 * Unit tests for wallet service functionality.
 * 
 * Tests core wallet operations including:
 * - Balance fetching and caching
 * - Transfer operations and validation
 * - Transaction history management
 * - Real-time updates and synchronization
 * - Error handling and offline scenarios
 * 
 * **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { walletService } from '../../../services/walletService';
import { supabase } from '../../../services/supabase';

// Mock Supabase
vi.mock('../../../services/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: {
      getUser: vi.fn()
    }
  }
}));

// Mock query client
vi.mock('../../../services/queryClient', () => ({
  queryClient: {
    invalidateQueries: vi.fn(),
    setQueryData: vi.fn(),
    getQueryData: vi.fn()
  }
}));

describe('WalletService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getBalance', () => {
    it('should fetch user balance successfully', async () => {
      // Arrange
      const mockBalance = { amount: 150.75 };
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockBalance, error: null })
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await walletService.getBalance('user-123');

      // Assert
      expect(result).toBe(150.75);
      expect(supabase.from).toHaveBeenCalledWith('balances');
      expect(mockSupabaseChain.select).toHaveBeenCalledWith('amount');
      expect(mockSupabaseChain.eq).toHaveBeenCalledWith('user_id', 'user-123');
    });

    it('should return 0 for new user with no balance record', async () => {
      // Arrange
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null })
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await walletService.getBalance('user-new');

      // Assert
      expect(result).toBe(0);
    });

    it('should handle database errors gracefully', async () => {
      // Arrange
      const mockError = { message: 'Database connection failed' };
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: mockError })
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act & Assert
      await expect(walletService.getBalance('user-123')).rejects.toThrow('Database connection failed');
    });
  });

  describe('transfer', () => {
    it('should execute transfer successfully', async () => {
      // Arrange
      const transferData = {
        to_phone: '+2348012345678',
        amount: 50.00,
        description: 'Test transfer'
      };

      const mockTransferResult = {
        id: 'txn-123',
        status: 'completed',
        from_user_id: 'user-sender',
        to_user_id: 'user-receiver',
        amount: 50.00
      };

      (supabase.rpc as any).mockResolvedValue({
        data: mockTransferResult,
        error: null
      });

      // Act
      const result = await walletService.transfer('user-sender', transferData);

      // Assert
      expect(result).toEqual(mockTransferResult);
      expect(supabase.rpc).toHaveBeenCalledWith('execute_transfer', {
        p_from_user_id: 'user-sender',
        p_to_phone: transferData.to_phone,
        p_amount: transferData.amount,
        p_description: transferData.description
      });
    });

    it('should handle insufficient balance error', async () => {
      // Arrange
      const transferData = {
        to_phone: '+2348012345678',
        amount: 1000.00
      };

      const mockError = { 
        message: 'Insufficient balance',
        code: 'INSUFFICIENT_BALANCE'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: mockError
      });

      // Act & Assert
      await expect(walletService.transfer('user-sender', transferData))
        .rejects.toThrow('Insufficient balance');
    });

    it('should handle recipient not found error', async () => {
      // Arrange
      const transferData = {
        to_phone: '+2348012345678',
        amount: 50.00
      };

      const mockError = {
        message: 'Recipient not found',
        code: 'USER_NOT_FOUND'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: mockError
      });

      // Act & Assert
      await expect(walletService.transfer('user-sender', transferData))
        .rejects.toThrow('Recipient not found');
    });
  });

  describe('getTransactionHistory', () => {
    it('should fetch transaction history with pagination', async () => {
      // Arrange
      const mockTransactions = [
        {
          id: 'txn-1',
          type: 'transfer',
          amount: 25.00,
          status: 'completed',
          created_at: '2024-01-01T00:00:00Z'
        },
        {
          id: 'txn-2',
          type: 'purchase',
          amount: 50.00,
          status: 'completed',
          created_at: '2024-01-02T00:00:00Z'
        }
      ];

      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data: mockTransactions, error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await walletService.getTransactionHistory('user-123', 1, 10);

      // Assert
      expect(result).toEqual(mockTransactions);
      expect(mockSupabaseChain.range).toHaveBeenCalledWith(0, 9); // page 1, limit 10
      expect(mockSupabaseChain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    });

    it('should handle empty transaction history', async () => {
      // Arrange
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data: [], error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await walletService.getTransactionHistory('user-123', 1, 10);

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe('validatePhoneNumber', () => {
    it('should validate Nigerian phone numbers correctly', () => {
      // Valid formats
      const validPhones = [
        '+2348012345678',
        '+2347012345678',
        '+2349012345678',
        '08012345678',
        '07012345678',
        '09012345678'
      ];

      validPhones.forEach(phone => {
        expect(walletService.validatePhoneNumber(phone)).toBe(true);
      });
    });

    it('should reject invalid phone numbers', () => {
      // Invalid formats
      const invalidPhones = [
        '+1234567890',     // Wrong country code
        '12345',           // Too short
        '+234801234567890', // Too long
        'abc123',          // Non-numeric
        '',                // Empty
        '+234501234567'    // Invalid network code
      ];

      invalidPhones.forEach(phone => {
        expect(walletService.validatePhoneNumber(phone)).toBe(false);
      });
    });
  });

  describe('formatAmount', () => {
    it('should format amounts to 2 decimal places', () => {
      expect(walletService.formatAmount(100)).toBe('100.00');
      expect(walletService.formatAmount(100.5)).toBe('100.50');
      expect(walletService.formatAmount(100.555)).toBe('100.56'); // Rounded
      expect(walletService.formatAmount(0)).toBe('0.00');
    });

    it('should handle large amounts correctly', () => {
      expect(walletService.formatAmount(1000000)).toBe('1,000,000.00');
      expect(walletService.formatAmount(1234567.89)).toBe('1,234,567.89');
    });
  });

  describe('caching', () => {
    it('should cache balance data', async () => {
      // Arrange
      const mockBalance = { amount: 150.75 };
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockBalance, error: null })
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act - First call
      await walletService.getBalance('user-123');
      
      // Act - Second call (should use cache)
      await walletService.getBalance('user-123');

      // Assert - Should only call database once due to caching
      expect(supabase.from).toHaveBeenCalledTimes(1);
    });
  });

  describe('error handling', () => {
    it('should handle network errors gracefully', async () => {
      // Arrange
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockRejectedValue(new Error('Network error'))
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act & Assert
      await expect(walletService.getBalance('user-123')).rejects.toThrow('Network error');
    });

    it('should handle timeout errors', async () => {
      // Arrange
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockImplementation(() => 
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Request timeout')), 100)
          )
        )
      };
      
      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act & Assert
      await expect(walletService.getBalance('user-123')).rejects.toThrow('Request timeout');
    });
  });

  describe('real-time updates', () => {
    it('should invalidate cache on balance updates', async () => {
      // Arrange
      const { queryClient } = await import('../../../services/queryClient');
      
      // Act
      await walletService.invalidateBalanceCache('user-123');

      // Assert
      expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['balance', 'user-123']
      });
    });

    it('should update cached data optimistically', async () => {
      // Arrange
      const { queryClient } = await import('../../../services/queryClient');
      const newBalance = 200.50;
      
      // Act
      await walletService.updateBalanceCache('user-123', newBalance);

      // Assert
      expect(queryClient.setQueryData).toHaveBeenCalledWith(
        ['balance', 'user-123'],
        newBalance
      );
    });
  });
});