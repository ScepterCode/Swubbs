/**
 * Unit tests for escrow service functionality.
 * 
 * Tests core escrow operations including:
 * - Escrow creation and fund locking
 * - PIN handling and verification
 * - Fund release and timeout management
 * - Status tracking and updates
 * - Error handling and validation
 * 
 * **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { escrowService } from '../../../services/escrowService';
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
    setQueryData: vi.fn()
  }
}));

describe('EscrowService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createEscrow', () => {
    it('should create escrow successfully', async () => {
      // Arrange
      const escrowData = {
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        amount: 100.00,
        product_id: 'product-789',
        expires_in_hours: 72
      };

      const mockEscrowResult = {
        id: 'escrow-123',
        pin: '123456',
        status: 'locked',
        expires_at: '2024-01-04T12:00:00Z'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: mockEscrowResult,
        error: null
      });

      // Act
      const result = await escrowService.createEscrow(escrowData);

      // Assert
      expect(result).toEqual(mockEscrowResult);
      expect(supabase.rpc).toHaveBeenCalledWith('create_escrow_transaction', {
        p_buyer_id: escrowData.buyer_id,
        p_seller_id: escrowData.seller_id,
        p_amount: escrowData.amount,
        p_product_id: escrowData.product_id,
        p_expires_in_hours: escrowData.expires_in_hours
      });
    });

    it('should handle insufficient balance error', async () => {
      // Arrange
      const escrowData = {
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        amount: 1000.00,
        product_id: 'product-789'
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
      await expect(escrowService.createEscrow(escrowData))
        .rejects.toThrow('Insufficient balance');
    });

    it('should validate escrow amount', () => {
      // Arrange
      const invalidEscrowData = {
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        amount: 0,
        product_id: 'product-789'
      };

      // Act & Assert
      expect(() => escrowService.validateEscrowData(invalidEscrowData))
        .toThrow('Amount must be greater than 0');
    });

    it('should validate required fields', () => {
      // Arrange
      const incompleteEscrowData = {
        buyer_id: 'buyer-123',
        amount: 100.00,
        product_id: 'product-789'
        // Missing seller_id
      };

      // Act & Assert
      expect(() => escrowService.validateEscrowData(incompleteEscrowData))
        .toThrow('Seller ID is required');
    });
  });

  describe('releaseEscrow', () => {
    it('should release escrow with valid PIN', async () => {
      // Arrange
      const releaseData = {
        escrow_id: 'escrow-123',
        pin: '123456'
      };

      const mockReleaseResult = {
        id: 'escrow-123',
        status: 'released',
        released_at: '2024-01-01T12:00:00Z'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: mockReleaseResult,
        error: null
      });

      // Act
      const result = await escrowService.releaseEscrow(releaseData);

      // Assert
      expect(result).toEqual(mockReleaseResult);
      expect(supabase.rpc).toHaveBeenCalledWith('release_escrow_funds', {
        p_escrow_id: releaseData.escrow_id,
        p_pin: releaseData.pin
      });
    });

    it('should handle invalid PIN error', async () => {
      // Arrange
      const releaseData = {
        escrow_id: 'escrow-123',
        pin: 'wrong-pin'
      };

      const mockError = {
        message: 'Invalid PIN',
        code: 'INVALID_PIN'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: mockError
      });

      // Act & Assert
      await expect(escrowService.releaseEscrow(releaseData))
        .rejects.toThrow('Invalid PIN');
    });

    it('should handle escrow not found error', async () => {
      // Arrange
      const releaseData = {
        escrow_id: 'nonexistent-escrow',
        pin: '123456'
      };

      const mockError = {
        message: 'Escrow not found',
        code: 'ESCROW_NOT_FOUND'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: mockError
      });

      // Act & Assert
      await expect(escrowService.releaseEscrow(releaseData))
        .rejects.toThrow('Escrow not found');
    });

    it('should validate PIN format', () => {
      // Valid PINs
      const validPins = ['123456', '000000', '999999'];
      validPins.forEach(pin => {
        expect(escrowService.validatePin(pin)).toBe(true);
      });

      // Invalid PINs
      const invalidPins = ['12345', '1234567', 'abc123', '', '12-34-56'];
      invalidPins.forEach(pin => {
        expect(escrowService.validatePin(pin)).toBe(false);
      });
    });
  });

  describe('getEscrowStatus', () => {
    it('should fetch escrow status successfully', async () => {
      // Arrange
      const escrowId = 'escrow-123';
      const mockEscrowStatus = {
        id: escrowId,
        status: 'locked',
        amount: 100.00,
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        expires_at: '2024-01-04T12:00:00Z',
        created_at: '2024-01-01T12:00:00Z'
      };

      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockEscrowStatus, error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await escrowService.getEscrowStatus(escrowId);

      // Assert
      expect(result).toEqual(mockEscrowStatus);
      expect(supabase.from).toHaveBeenCalledWith('escrows');
      expect(mockSupabaseChain.eq).toHaveBeenCalledWith('id', escrowId);
    });

    it('should handle escrow not found', async () => {
      // Arrange
      const escrowId = 'nonexistent-escrow';
      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await escrowService.getEscrowStatus(escrowId);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe('getUserEscrows', () => {
    it('should fetch user escrows as buyer', async () => {
      // Arrange
      const userId = 'user-123';
      const mockEscrows = [
        {
          id: 'escrow-1',
          status: 'locked',
          amount: 50.00,
          role: 'buyer'
        },
        {
          id: 'escrow-2',
          status: 'released',
          amount: 75.00,
          role: 'buyer'
        }
      ];

      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: mockEscrows, error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await escrowService.getUserEscrows(userId);

      // Assert
      expect(result).toEqual(mockEscrows);
      expect(mockSupabaseChain.or).toHaveBeenCalledWith(
        `buyer_id.eq.${userId},seller_id.eq.${userId}`
      );
    });

    it('should fetch user escrows as seller', async () => {
      // Arrange
      const userId = 'user-456';
      const mockEscrows = [
        {
          id: 'escrow-3',
          status: 'locked',
          amount: 100.00,
          role: 'seller'
        }
      ];

      const mockSupabaseChain = {
        select: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: mockEscrows, error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await escrowService.getUserEscrows(userId);

      // Assert
      expect(result).toEqual(mockEscrows);
    });
  });

  describe('disputeEscrow', () => {
    it('should create dispute successfully', async () => {
      // Arrange
      const disputeData = {
        escrow_id: 'escrow-123',
        reason: 'Item not as described',
        user_id: 'buyer-123'
      };

      const mockDisputeResult = {
        id: 'escrow-123',
        status: 'disputed',
        dispute_reason: disputeData.reason,
        disputed_at: '2024-01-01T12:00:00Z'
      };

      const mockSupabaseChain = {
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockResolvedValue({ data: [mockDisputeResult], error: null })
      };

      (supabase.from as any).mockReturnValue(mockSupabaseChain);

      // Act
      const result = await escrowService.disputeEscrow(disputeData);

      // Assert
      expect(result).toEqual(mockDisputeResult);
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        status: 'disputed',
        dispute_reason: disputeData.reason,
        disputed_at: expect.any(String),
        disputed_by: disputeData.user_id
      });
    });

    it('should validate dispute reason', () => {
      // Valid reasons
      const validReasons = [
        'Item not as described',
        'Item not received',
        'Quality issues',
        'Wrong item sent'
      ];

      validReasons.forEach(reason => {
        expect(escrowService.validateDisputeReason(reason)).toBe(true);
      });

      // Invalid reasons
      const invalidReasons = ['', 'a', 'x'.repeat(501)]; // Empty, too short, too long

      invalidReasons.forEach(reason => {
        expect(escrowService.validateDisputeReason(reason)).toBe(false);
      });
    });
  });

  describe('timeout handling', () => {
    it('should check for expired escrows', async () => {
      // Arrange
      const mockExpiredEscrows = [
        {
          id: 'escrow-expired-1',
          status: 'expired',
          buyer_id: 'buyer-123',
          amount: 50.00
        },
        {
          id: 'escrow-expired-2',
          status: 'expired',
          buyer_id: 'buyer-456',
          amount: 75.00
        }
      ];

      (supabase.rpc as any).mockResolvedValue({
        data: mockExpiredEscrows,
        error: null
      });

      // Act
      const result = await escrowService.processExpiredEscrows();

      // Assert
      expect(result).toEqual(mockExpiredEscrows);
      expect(supabase.rpc).toHaveBeenCalledWith('return_expired_escrows');
    });

    it('should calculate time remaining correctly', () => {
      // Arrange
      const now = new Date('2024-01-01T12:00:00Z');
      const expiresAt = new Date('2024-01-01T15:00:00Z'); // 3 hours later

      // Act
      const timeRemaining = escrowService.calculateTimeRemaining(expiresAt, now);

      // Assert
      expect(timeRemaining.hours).toBe(3);
      expect(timeRemaining.minutes).toBe(0);
      expect(timeRemaining.expired).toBe(false);
    });

    it('should detect expired escrows', () => {
      // Arrange
      const now = new Date('2024-01-01T16:00:00Z');
      const expiresAt = new Date('2024-01-01T15:00:00Z'); // 1 hour ago

      // Act
      const timeRemaining = escrowService.calculateTimeRemaining(expiresAt, now);

      // Assert
      expect(timeRemaining.expired).toBe(true);
      expect(timeRemaining.hours).toBe(0);
      expect(timeRemaining.minutes).toBe(0);
    });
  });

  describe('error handling', () => {
    it('should handle network errors gracefully', async () => {
      // Arrange
      (supabase.rpc as any).mockRejectedValue(new Error('Network error'));

      // Act & Assert
      await expect(escrowService.createEscrow({
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        amount: 100.00,
        product_id: 'product-789'
      })).rejects.toThrow('Network error');
    });

    it('should handle database errors', async () => {
      // Arrange
      const mockError = {
        message: 'Database constraint violation',
        code: 'CONSTRAINT_VIOLATION'
      };

      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: mockError
      });

      // Act & Assert
      await expect(escrowService.createEscrow({
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        amount: 100.00,
        product_id: 'product-789'
      })).rejects.toThrow('Database constraint violation');
    });
  });

  describe('real-time updates', () => {
    it('should invalidate escrow cache on status change', async () => {
      // Arrange
      const { queryClient } = await import('../../../services/queryClient');
      
      // Act
      await escrowService.invalidateEscrowCache('escrow-123');

      // Assert
      expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['escrow', 'escrow-123']
      });
    });

    it('should update escrow status optimistically', async () => {
      // Arrange
      const { queryClient } = await import('../../../services/queryClient');
      const updatedEscrow = {
        id: 'escrow-123',
        status: 'released',
        released_at: '2024-01-01T12:00:00Z'
      };
      
      // Act
      await escrowService.updateEscrowCache('escrow-123', updatedEscrow);

      // Assert
      expect(queryClient.setQueryData).toHaveBeenCalledWith(
        ['escrow', 'escrow-123'],
        updatedEscrow
      );
    });
  });
});