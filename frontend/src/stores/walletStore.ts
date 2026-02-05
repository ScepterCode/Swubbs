import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Balance, Transaction, WalletState, TransferFormData, TransactionFilter } from '../types';
import { walletService } from '../services/walletService';
import { offlineService } from '../services/offlineService';

interface WalletStore extends WalletState {
  // Additional state for filtering
  currentFilters: TransactionFilter;
  currentPage: number;
  hasMoreTransactions: boolean;
  totalTransactionCount: number;
  
  // Offline state
  offlineState: any;
  
  // Actions
  fetchBalance: () => Promise<void>;
  transferTokens: (transferData: TransferFormData) => Promise<{
    success: boolean;
    transactionId: string;
    message: string;
    recipientRegistered: boolean;
    smsSent: boolean;
  }>;
  fetchTransactionHistory: (page?: number, filters?: TransactionFilter, append?: boolean) => Promise<void>;
  loadMoreTransactions: () => Promise<void>;
  syncBalance: () => Promise<void>;
  setOfflineStatus: (isOffline: boolean) => void;
  clearError: () => void;
  
  // New transaction actions
  getTransactionDetails: (transactionId: string) => Promise<Transaction>;
  cancelTransaction: (transactionId: string) => Promise<void>;
  
  // Filter management
  setFilters: (filters: TransactionFilter) => void;
  clearFilters: () => void;
  
  // Real-time subscriptions
  subscribeToUpdates: (userId: string) => () => void;
  
  // Cached data management
  setCachedBalance: (balance: Balance) => void;
  getCachedBalance: () => Balance | null;
  
  // Offline functionality
  retryFailedActions: () => Promise<void>;
  subscribeToOfflineState: () => () => void;
}

export const useWalletStore = create<WalletStore>()(
  persist(
    (set, get) => ({
      // Initial state
      balance: null,
      transactions: [],
      isLoading: false,
      error: null,
      lastSyncAt: null,
      isOffline: false,
      currentFilters: {},
      currentPage: 1,
      hasMoreTransactions: false,
      totalTransactionCount: 0,
      offlineState: offlineService.getState(),

      // Actions
      fetchBalance: async () => {
        set({ isLoading: true, error: null });
        
        try {
          const balance = await walletService.getBalance();
          set({ 
            balance, 
            isLoading: false, 
            lastSyncAt: new Date().toISOString(),
            error: null,
            isOffline: false
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to fetch balance';
          
          // Check if we have cached data to show
          const cachedBalance = offlineService.getCachedBalance();
          if (cachedBalance && !offlineService.isOnline()) {
            set({ 
              balance: cachedBalance,
              isLoading: false, 
              error: null,
              isOffline: true
            });
          } else {
            set({ 
              isLoading: false, 
              error: errorMessage,
              isOffline: !offlineService.isOnline()
            });
          }
        }
      },

      transferTokens: async (transferData: TransferFormData) => {
        set({ isLoading: true, error: null });
        
        try {
          const result = await walletService.transferTokens(transferData);
          
          // Only refresh if the transfer was actually processed (not queued)
          if (result.success) {
            await get().fetchBalance();
            await get().fetchTransactionHistory(1);
          }
          
          set({ isLoading: false });
          return result;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Transfer failed';
          set({ 
            isLoading: false, 
            error: errorMessage,
            isOffline: !offlineService.isOnline()
          });
          throw error;
        }
      },

      fetchTransactionHistory: async (page: number = 1, filters: TransactionFilter = {}, append: boolean = false) => {
        set({ isLoading: true, error: null });
        
        try {
          const historyResponse = await walletService.getTransactionHistory(page, 20, filters);
          
          // If it's the first page or not appending, replace transactions; otherwise, append
          const newTransactions = (page === 1 || !append)
            ? historyResponse.transactions 
            : [...get().transactions, ...historyResponse.transactions];
          
          set({ 
            transactions: newTransactions,
            currentPage: page,
            hasMoreTransactions: historyResponse.hasNext,
            totalTransactionCount: historyResponse.totalCount,
            currentFilters: filters,
            isLoading: false,
            error: null,
            isOffline: false
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to fetch transaction history';
          
          // Check if we have cached data to show (only for first page)
          if (page === 1 && !offlineService.isOnline()) {
            const cachedTransactions = offlineService.getCachedTransactions();
            if (cachedTransactions.length > 0) {
              set({ 
                transactions: cachedTransactions,
                currentPage: 1,
                hasMoreTransactions: false,
                totalTransactionCount: cachedTransactions.length,
                currentFilters: filters,
                isLoading: false,
                error: null,
                isOffline: true
              });
              return;
            }
          }
          
          set({ 
            isLoading: false, 
            error: errorMessage,
            isOffline: !offlineService.isOnline()
          });
        }
      },

      loadMoreTransactions: async () => {
        const { currentPage, currentFilters, hasMoreTransactions, isLoading } = get();
        
        if (!hasMoreTransactions || isLoading || !offlineService.isOnline()) return;
        
        const nextPage = currentPage + 1;
        await get().fetchTransactionHistory(nextPage, currentFilters, true);
      },

      syncBalance: async () => {
        try {
          const syncResult = await walletService.syncBalance();
          set({ 
            balance: syncResult.balance,
            lastSyncAt: syncResult.syncedAt,
            isOffline: false,
            error: null 
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to sync balance';
          set({ 
            error: errorMessage,
            isOffline: !offlineService.isOnline()
          });
        }
      },

      setOfflineStatus: (isOffline: boolean) => {
        set({ isOffline });
      },

      clearError: () => {
        set({ error: null });
      },

      getTransactionDetails: async (transactionId: string) => {
        try {
          return await walletService.getTransactionDetails(transactionId);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to get transaction details';
          set({ 
            error: errorMessage,
            isOffline: !offlineService.isOnline()
          });
          throw error;
        }
      },

      cancelTransaction: async (transactionId: string) => {
        set({ isLoading: true, error: null });
        
        try {
          await walletService.cancelTransaction(transactionId);
          
          // Refresh balance and transactions after cancellation
          await get().fetchBalance();
          await get().fetchTransactionHistory(1, get().currentFilters);
          
          set({ isLoading: false });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to cancel transaction';
          set({ 
            isLoading: false, 
            error: errorMessage,
            isOffline: !offlineService.isOnline()
          });
          throw error;
        }
      },

      setFilters: (filters: TransactionFilter) => {
        set({ currentFilters: filters });
        // Automatically fetch with new filters
        get().fetchTransactionHistory(1, filters);
      },

      clearFilters: () => {
        set({ currentFilters: {} });
        get().fetchTransactionHistory(1, {});
      },

      subscribeToUpdates: (userId: string) => {
        // Subscribe to balance changes
        const unsubscribeBalance = walletService.subscribeToBalanceChanges(
          userId,
          (balance: Balance) => {
            set({ 
              balance,
              lastSyncAt: new Date().toISOString(),
              isOffline: false 
            });
          }
        );

        // Subscribe to transaction changes
        const unsubscribeTransactions = walletService.subscribeToTransactionChanges(
          userId,
          (transaction: Transaction) => {
            const currentTransactions = get().transactions;
            const existingIndex = currentTransactions.findIndex(tx => tx.id === transaction.id);
            
            let updatedTransactions;
            if (existingIndex >= 0) {
              // Update existing transaction
              updatedTransactions = [...currentTransactions];
              updatedTransactions[existingIndex] = transaction;
            } else {
              // Add new transaction at the beginning
              updatedTransactions = [transaction, ...currentTransactions];
            }
            
            set({ transactions: updatedTransactions });
          }
        );

        // Return cleanup function
        return () => {
          unsubscribeBalance();
          unsubscribeTransactions();
        };
      },

      setCachedBalance: (balance: Balance) => {
        set({ balance });
      },

      getCachedBalance: () => {
        return get().balance;
      },

      retryFailedActions: async () => {
        try {
          await walletService.retryFailedActions();
          // Refresh data after retrying actions
          await get().fetchBalance();
          await get().fetchTransactionHistory(1, get().currentFilters);
        } catch (error) {
          console.error('Failed to retry actions:', error);
        }
      },

      subscribeToOfflineState: () => {
        return offlineService.subscribe((offlineState) => {
          set({ 
            offlineState,
            isOffline: !offlineState.isOnline
          });
          
          // If we just came back online, try to sync data
          if (offlineState.isOnline && get().isOffline) {
            get().fetchBalance();
            get().fetchTransactionHistory(1, get().currentFilters);
          }
        });
      },
    }),
    {
      name: 'wallet-store',
      partialize: (state) => ({
        balance: state.balance,
        transactions: state.transactions.slice(0, 10), // Cache only recent transactions
        lastSyncAt: state.lastSyncAt,
      }),
    }
  )
);