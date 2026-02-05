import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  ReferralState, 
  ReferralDashboardData, 
  ReferralTreeNode, 
  Commission,
  ReferralCodeRequest 
} from '../types';
import { referralService } from '../services/referralService';

interface ReferralStore extends ReferralState {
  // Actions
  fetchDashboardData: () => Promise<void>;
  generateReferralCode: (request?: ReferralCodeRequest) => Promise<{
    referralCode: string;
    referralLink: string;
    createdAt: string;
  }>;
  fetchReferralTree: (maxDepth?: number) => Promise<void>;
  fetchCommissionHistory: (page?: number, level?: number, append?: boolean) => Promise<void>;
  loadMoreCommissions: () => Promise<void>;
  getMyReferralCode: () => Promise<{
    hasCode: boolean;
    referralCode?: string;
    referralLink?: string;
    message: string;
  }>;
  validateReferralCode: (code: string) => Promise<{
    isValid: boolean;
    referrerId?: string;
    referrerPhone?: string;
    commissionRate?: number;
    errorMessage?: string;
  }>;
  
  // Real-time subscriptions
  subscribeToUpdates: (userId: string) => () => void;
  
  // Utility actions
  clearError: () => void;
  refreshDashboard: () => Promise<void>;
}

export const useReferralStore = create<ReferralStore>()(
  persist(
    (set, get) => ({
      // Initial state
      dashboardData: null,
      referralTree: [],
      commissionHistory: [],
      isLoading: false,
      error: null,
      currentPage: 1,
      hasMoreCommissions: false,
      totalCommissionCount: 0,

      // Actions
      fetchDashboardData: async () => {
        set({ isLoading: true, error: null });
        
        try {
          const dashboardData = await referralService.getReferralDashboard();
          set({ 
            dashboardData, 
            isLoading: false,
            error: null 
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to fetch dashboard data';
          set({ 
            isLoading: false, 
            error: errorMessage 
          });
        }
      },

      generateReferralCode: async (request: ReferralCodeRequest = {}) => {
        set({ isLoading: true, error: null });
        
        try {
          const result = await referralService.generateReferralCode(request);
          
          // Refresh dashboard data to get updated referral code
          await get().fetchDashboardData();
          
          set({ isLoading: false });
          return result;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to generate referral code';
          set({ 
            isLoading: false, 
            error: errorMessage 
          });
          throw error;
        }
      },

      fetchReferralTree: async (maxDepth: number = 3) => {
        set({ isLoading: true, error: null });
        
        try {
          const referralTree = await referralService.getReferralTree(maxDepth);
          set({ 
            referralTree, 
            isLoading: false,
            error: null 
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to fetch referral tree';
          set({ 
            isLoading: false, 
            error: errorMessage 
          });
        }
      },

      fetchCommissionHistory: async (page: number = 1, level?: number, append: boolean = false) => {
        set({ isLoading: true, error: null });
        
        try {
          const historyResponse = await referralService.getCommissionHistory(page, 20, level);
          
          // If it's the first page or not appending, replace commissions; otherwise, append
          const newCommissions = (page === 1 || !append)
            ? historyResponse.commissions 
            : [...get().commissionHistory, ...historyResponse.commissions];
          
          set({ 
            commissionHistory: newCommissions,
            currentPage: page,
            hasMoreCommissions: historyResponse.hasNext,
            totalCommissionCount: historyResponse.totalCount,
            isLoading: false,
            error: null 
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to fetch commission history';
          set({ 
            isLoading: false, 
            error: errorMessage 
          });
        }
      },

      loadMoreCommissions: async () => {
        const { currentPage, hasMoreCommissions, isLoading } = get();
        
        if (!hasMoreCommissions || isLoading) return;
        
        const nextPage = currentPage + 1;
        await get().fetchCommissionHistory(nextPage, undefined, true);
      },

      getMyReferralCode: async () => {
        try {
          return await referralService.getMyReferralCode();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to get referral code';
          set({ error: errorMessage });
          throw error;
        }
      },

      validateReferralCode: async (code: string) => {
        try {
          return await referralService.validateReferralCode(code);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to validate referral code';
          set({ error: errorMessage });
          throw error;
        }
      },

      subscribeToUpdates: (userId: string) => {
        // Subscribe to commission updates
        const unsubscribeCommissions = referralService.subscribeToCommissionUpdates(
          userId,
          (commission: Commission) => {
            const currentCommissions = get().commissionHistory;
            const existingIndex = currentCommissions.findIndex(c => c.id === commission.id);
            
            let updatedCommissions;
            if (existingIndex >= 0) {
              // Update existing commission
              updatedCommissions = [...currentCommissions];
              updatedCommissions[existingIndex] = commission;
            } else {
              // Add new commission at the beginning
              updatedCommissions = [commission, ...currentCommissions];
            }
            
            set({ commissionHistory: updatedCommissions });
            
            // Also refresh dashboard data to update stats
            get().fetchDashboardData();
          }
        );

        // Subscribe to referral updates
        const unsubscribeReferrals = referralService.subscribeToReferralUpdates(
          userId,
          () => {
            // Refresh dashboard and tree when new referrals are added
            get().fetchDashboardData();
            get().fetchReferralTree();
          }
        );

        // Return cleanup function
        return () => {
          unsubscribeCommissions();
          unsubscribeReferrals();
        };
      },

      clearError: () => {
        set({ error: null });
      },

      refreshDashboard: async () => {
        await Promise.all([
          get().fetchDashboardData(),
          get().fetchReferralTree(),
          get().fetchCommissionHistory(1),
        ]);
      },
    }),
    {
      name: 'referral-store',
      partialize: (state) => ({
        dashboardData: state.dashboardData,
        referralTree: state.referralTree.slice(0, 50), // Cache limited tree data
        commissionHistory: state.commissionHistory.slice(0, 20), // Cache recent commissions
      }),
    }
  )
);