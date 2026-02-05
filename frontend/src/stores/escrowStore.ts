import { create } from 'zustand';
import type { Escrow } from '../types';
import { escrowService } from '../services/escrowService';

interface EscrowState {
  escrows: Escrow[];
  isLoading: boolean;
  error: string | null;
  
  // Actions
  fetchUserEscrows: (status?: 'locked' | 'released' | 'expired' | 'disputed') => Promise<void>;
  createEscrow: (request: {
    sellerId: string;
    amount: number;
    productId?: string;
    expiresInHours?: number;
    description?: string;
  }) => Promise<{ success: boolean; escrowId?: string; pin?: string; error?: string }>;
  releaseEscrow: (escrowId: string, pin: string) => Promise<{ success: boolean; error?: string }>;
  disputeEscrow: (escrowId: string, reason: string) => Promise<{ success: boolean; error?: string }>;
  updateEscrow: (escrow: Escrow) => void;
  clearError: () => void;
}

export const useEscrowStore = create<EscrowState>((set, get) => ({
  escrows: [],
  isLoading: false,
  error: null,

  fetchUserEscrows: async (status) => {
    set({ isLoading: true, error: null });
    try {
      const escrows = await escrowService.getUserEscrows(status);
      set({ escrows, isLoading: false });
    } catch (error) {
      set({ 
        error: error instanceof Error ? error.message : 'Failed to fetch escrows',
        isLoading: false 
      });
    }
  },

  createEscrow: async (request) => {
    set({ isLoading: true, error: null });
    try {
      const response = await escrowService.createEscrow(request);
      
      if (response.success) {
        // Refresh escrows list
        await get().fetchUserEscrows();
        set({ isLoading: false });
        return { 
          success: true, 
          escrowId: response.escrowId, 
          pin: response.pin 
        };
      } else {
        set({ isLoading: false });
        return { success: false, error: 'Failed to create escrow' };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to create escrow';
      set({ error: errorMessage, isLoading: false });
      return { success: false, error: errorMessage };
    }
  },

  releaseEscrow: async (escrowId, pin) => {
    set({ isLoading: true, error: null });
    try {
      const response = await escrowService.releaseEscrow({ escrowId, pin });
      
      if (response.success) {
        // Update the specific escrow in the list
        const updatedEscrow = await escrowService.getEscrow(escrowId);
        get().updateEscrow(updatedEscrow);
        set({ isLoading: false });
        return { success: true };
      } else {
        set({ isLoading: false });
        return { success: false, error: 'Failed to release escrow' };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to release escrow';
      set({ error: errorMessage, isLoading: false });
      return { success: false, error: errorMessage };
    }
  },

  disputeEscrow: async (escrowId, reason) => {
    set({ isLoading: true, error: null });
    try {
      const response = await escrowService.disputeEscrow(escrowId, reason);
      
      if (response.success) {
        // Update the specific escrow in the list
        const updatedEscrow = await escrowService.getEscrow(escrowId);
        get().updateEscrow(updatedEscrow);
        set({ isLoading: false });
        return { success: true };
      } else {
        set({ isLoading: false });
        return { success: false, error: 'Failed to dispute escrow' };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to dispute escrow';
      set({ error: errorMessage, isLoading: false });
      return { success: false, error: errorMessage };
    }
  },

  updateEscrow: (updatedEscrow) => {
    set((state) => ({
      escrows: state.escrows.map((escrow) =>
        escrow.id === updatedEscrow.id ? updatedEscrow : escrow
      ),
    }));
  },

  clearError: () => set({ error: null }),
}));