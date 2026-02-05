import { supabase } from './supabase';
import type { Balance, Transaction, TransferFormData, TransactionHistoryResponse } from '../types';
import { offlineService } from './offlineService';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

class WalletService {
  private async getAuthHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('No authentication token available');
    }
    
    return {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    };
  }

  private async makeRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
    // Check if we're offline
    if (!offlineService.isOnline()) {
      throw new Error('No network connection available');
    }

    try {
      const response = await fetch(url, options);
      
      if (!response.ok) {
        throw new Error(`Request failed: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      // If it's a network error, mark as offline
      if (error instanceof TypeError && error.message.includes('fetch')) {
        console.log('Network error detected, checking connection...');
        await offlineService.checkNetworkConnection();
      }
      throw error;
    }
  }

  async getBalance(): Promise<Balance> {
    try {
      const headers = await this.getAuthHeaders();
      const data = await this.makeRequest<any>(`${API_BASE_URL}/wallet/balance`, {
        headers,
      });

      const balance: Balance = {
        userId: data.user_id,
        amount: parseFloat(data.amount),
        updatedAt: data.updated_at,
      };

      // Cache the balance for offline use
      offlineService.cacheBalance(balance);
      
      return balance;
    } catch (error) {
      console.error('Error fetching balance:', error);
      
      // If offline, try to return cached balance
      if (!offlineService.isOnline()) {
        const cachedBalance = offlineService.getCachedBalance();
        if (cachedBalance) {
          console.log('Returning cached balance due to offline status');
          return cachedBalance;
        }
      }
      
      throw error;
    }
  }

  async transferTokens(transferData: TransferFormData): Promise<{ 
    success: boolean; 
    transactionId: string; 
    message: string;
    recipientRegistered: boolean;
    smsSent: boolean;
  }> {
    try {
      const headers = await this.getAuthHeaders();
      const result = await this.makeRequest<any>(`${API_BASE_URL}/wallet/transfer`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to_phone: transferData.toPhone,
          amount: transferData.amount,
          description: transferData.description,
        }),
      });

      return result;
    } catch (error) {
      console.error('Error transferring tokens:', error);
      
      // If offline, queue the transfer for later processing
      if (!offlineService.isOnline()) {
        const actionId = offlineService.queueAction('transfer', transferData);
        console.log(`Transfer queued for offline processing: ${actionId}`);
        
        // Return a pending response
        return {
          success: false,
          transactionId: actionId,
          message: 'Transfer queued for processing when connection is restored',
          recipientRegistered: false,
          smsSent: false,
        };
      }
      
      throw error;
    }
  }

  async processPendingTransfers(): Promise<{ success: boolean; processedTransfers: number; message: string }> {
    try {
      const headers = await this.getAuthHeaders();
      return await this.makeRequest<any>(`${API_BASE_URL}/wallet/process-pending-transfers`, {
        method: 'POST',
        headers,
      });
    } catch (error) {
      console.error('Error processing pending transfers:', error);
      throw error;
    }
  }

  async getTransactionHistory(
    page: number = 1, 
    pageSize: number = 20,
    filters?: {
      transactionType?: string;
      status?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
    }
  ): Promise<TransactionHistoryResponse> {
    try {
      const headers = await this.getAuthHeaders();
      
      // Build query parameters
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      });
      
      if (filters?.transactionType) {
        params.append('transaction_type', filters.transactionType);
      }
      if (filters?.status) {
        params.append('status', filters.status);
      }
      if (filters?.search) {
        params.append('search', filters.search);
      }
      if (filters?.dateFrom) {
        params.append('date_from', filters.dateFrom);
      }
      if (filters?.dateTo) {
        params.append('date_to', filters.dateTo);
      }
      
      const data = await this.makeRequest<any>(
        `${API_BASE_URL}/wallet/history?${params.toString()}`,
        { headers }
      );

      const response: TransactionHistoryResponse = {
        transactions: data.transactions.map((tx: any) => ({
          id: tx.id,
          type: tx.type,
          fromUserId: tx.from_user_id,
          toUserId: tx.to_user_id,
          amount: parseFloat(tx.amount),
          status: tx.status,
          metadata: tx.metadata,
          createdAt: tx.created_at,
        })),
        totalCount: data.total_count,
        page: data.page,
        pageSize: data.page_size,
        hasNext: data.has_next,
      };

      // Cache transactions for offline use (only first page)
      if (page === 1) {
        offlineService.cacheTransactions(response.transactions);
      }

      return response;
    } catch (error) {
      console.error('Error fetching transaction history:', error);
      
      // If offline and requesting first page, try to return cached transactions
      if (!offlineService.isOnline() && page === 1) {
        const cachedTransactions = offlineService.getCachedTransactions();
        if (cachedTransactions.length > 0) {
          console.log('Returning cached transactions due to offline status');
          return {
            transactions: cachedTransactions,
            totalCount: cachedTransactions.length,
            page: 1,
            pageSize: cachedTransactions.length,
            hasNext: false,
          };
        }
      }
      
      throw error;
    }
  }

  async syncBalance(): Promise<{ success: boolean; balance: Balance; syncedAt: string }> {
    try {
      const headers = await this.getAuthHeaders();
      const data = await this.makeRequest<any>(`${API_BASE_URL}/wallet/balance/sync`, {
        headers,
      });

      const balance: Balance = {
        userId: data.balance.user_id,
        amount: parseFloat(data.balance.amount),
        updatedAt: data.balance.updated_at,
      };

      // Cache the synced balance
      offlineService.cacheBalance(balance);

      return {
        success: data.success,
        balance,
        syncedAt: data.synced_at,
      };
    } catch (error) {
      console.error('Error syncing balance:', error);
      
      // If offline, queue sync for later
      if (!offlineService.isOnline()) {
        offlineService.queueAction('balance_sync', {});
        throw new Error('Balance sync queued for when connection is restored');
      }
      
      throw error;
    }
  }

  // Real-time balance subscription
  subscribeToBalanceChanges(userId: string, callback: (balance: Balance) => void) {
    const channel = supabase
      .channel('balance-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'balances',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new) {
            const balance: Balance = {
              userId: payload.new.user_id,
              amount: parseFloat(payload.new.amount),
              updatedAt: payload.new.updated_at,
            };
            
            // Cache the updated balance
            offlineService.cacheBalance(balance);
            callback(balance);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  // Real-time transaction subscription
  subscribeToTransactionChanges(userId: string, callback: (transaction: Transaction) => void) {
    const channel = supabase
      .channel('transaction-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'transactions',
          filter: `or(from_user_id.eq.${userId},to_user_id.eq.${userId})`,
        },
        (payload) => {
          if (payload.new) {
            const transaction: Transaction = {
              id: payload.new.id,
              type: payload.new.type,
              fromUserId: payload.new.from_user_id,
              toUserId: payload.new.to_user_id,
              amount: parseFloat(payload.new.amount),
              status: payload.new.status,
              metadata: payload.new.metadata,
              createdAt: payload.new.created_at,
            };
            
            // Update cached transactions
            const cachedTransactions = offlineService.getCachedTransactions();
            const existingIndex = cachedTransactions.findIndex(tx => tx.id === transaction.id);
            
            if (existingIndex >= 0) {
              cachedTransactions[existingIndex] = transaction;
            } else {
              cachedTransactions.unshift(transaction);
            }
            
            // Keep only recent transactions in cache
            const updatedTransactions = cachedTransactions.slice(0, 20);
            offlineService.cacheTransactions(updatedTransactions);
            
            callback(transaction);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  async getTransactionDetails(transactionId: string): Promise<Transaction> {
    try {
      const headers = await this.getAuthHeaders();
      const data = await this.makeRequest<any>(`${API_BASE_URL}/wallet/transaction/${transactionId}`, {
        headers,
      });

      return {
        id: data.id,
        type: data.type,
        fromUserId: data.from_user_id,
        toUserId: data.to_user_id,
        amount: parseFloat(data.amount),
        status: data.status,
        metadata: data.metadata,
        createdAt: data.created_at,
      };
    } catch (error) {
      console.error('Error fetching transaction details:', error);
      
      // If offline, queue retry for later
      if (!offlineService.isOnline()) {
        offlineService.queueAction('transaction_retry', { transactionId });
        throw new Error('Transaction details request queued for when connection is restored');
      }
      
      throw error;
    }
  }

  async cancelTransaction(transactionId: string): Promise<{ success: boolean; message: string }> {
    try {
      const headers = await this.getAuthHeaders();
      return await this.makeRequest<any>(`${API_BASE_URL}/wallet/transaction/${transactionId}/update-status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ status: 'cancelled' }),
      });
    } catch (error) {
      console.error('Error cancelling transaction:', error);
      throw error;
    }
  }

  // Offline-specific methods
  async retryFailedActions(): Promise<void> {
    await offlineService.processPendingActions();
  }

  getOfflineState() {
    return offlineService.getState();
  }

  subscribeToOfflineState(callback: (state: any) => void) {
    return offlineService.subscribe(callback);
  }
}

export const walletService = new WalletService();