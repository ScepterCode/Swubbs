import React, { useEffect, useState } from 'react';
import { useWalletStore } from '../../stores/walletStore';
import { useAuth } from '../../hooks/useAuth';
import type { TransferFormData, Transaction, TransactionFilter as FilterType } from '../../types';
import BalanceCard from './BalanceCard';
import TransactionList from './TransactionList';
import TransferForm from './TransferForm';
import OfflineIndicator from './OfflineIndicator';
import OfflineActionQueue from './OfflineActionQueue';
import TransactionFilter from './TransactionFilter';
import TransactionDetailsModal from './TransactionDetailsModal';

const WalletDashboard: React.FC = () => {
  const { userProfile } = useAuth();
  const {
    balance,
    transactions,
    isLoading,
    error,
    lastSyncAt,
    isOffline,
    hasMoreTransactions,
    currentFilters,
    offlineState,
    fetchBalance,
    fetchTransactionHistory,
    loadMoreTransactions,
    transferTokens,
    syncBalance,
    subscribeToUpdates,
    subscribeToOfflineState,
    retryFailedActions,
    clearError,
    setOfflineStatus,
    setFilters,
    cancelTransaction,
    getTransactionDetails,
  } = useWalletStore();

  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [showTransactionDetails, setShowTransactionDetails] = useState(false);
  const [showOfflineQueue, setShowOfflineQueue] = useState(false);

  // Initialize wallet data and real-time subscriptions
  useEffect(() => {
    if (!userProfile?.id) return;

    // Fetch initial data
    fetchBalance();
    fetchTransactionHistory();

    // Set up real-time subscriptions
    const unsubscribeUpdates = subscribeToUpdates(userProfile.id);
    
    // Subscribe to offline state changes
    const unsubscribeOffline = subscribeToOfflineState();

    // Set up online/offline detection
    const handleOnline = () => {
      setOfflineStatus(false);
      syncBalance();
    };

    const handleOffline = () => {
      setOfflineStatus(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Check initial online status
    setOfflineStatus(!navigator.onLine);

    return () => {
      unsubscribeUpdates();
      unsubscribeOffline();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [userProfile?.id]);

  const handleTransfer = async (transferData: TransferFormData) => {
    setTransferError(null);
    setTransferSuccess(null);

    try {
      const result = await transferTokens(transferData);
      
      if (result.success) {
        let successMessage = result.message;
        
        if (!result.recipientRegistered) {
          successMessage += result.smsSent 
            ? ' SMS invitation sent successfully.' 
            : ' SMS invitation is pending.';
        }
        
        setTransferSuccess(successMessage);
        setShowTransferForm(false);
        
        // Clear success message after 8 seconds for invitation messages
        setTimeout(() => setTransferSuccess(null), 8000);
      } else {
        // Handle queued transfers (offline scenario)
        if (result.message.includes('queued')) {
          setTransferSuccess(result.message);
          setShowTransferForm(false);
          setTimeout(() => setTransferSuccess(null), 8000);
        } else {
          setTransferError('Transfer failed. Please try again.');
        }
      }

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Transfer failed';
      setTransferError(errorMessage);
      throw error;
    }
  };

  const handleRefreshBalance = () => {
    clearError();
    syncBalance();
  };

  const handleLoadMoreTransactions = () => {
    if (!isOffline) {
      loadMoreTransactions();
    }
  };

  const handleFilterChange = (filters: FilterType) => {
    if (!isOffline) {
      setFilters(filters);
    }
  };

  const handleTransactionClick = async (transaction: Transaction) => {
    try {
      const detailedTransaction = await getTransactionDetails(transaction.id);
      setSelectedTransaction(detailedTransaction);
      setShowTransactionDetails(true);
    } catch (error) {
      // If we can't get details, just show the transaction we have
      setSelectedTransaction(transaction);
      setShowTransactionDetails(true);
    }
  };

  const handleCancelTransaction = async (transactionId: string) => {
    try {
      await cancelTransaction(transactionId);
      setTransferSuccess('Transaction cancelled successfully');
      setShowTransactionDetails(false);
      setTimeout(() => setTransferSuccess(null), 5000);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to cancel transaction';
      setTransferError(errorMessage);
      setTimeout(() => setTransferError(null), 5000);
    }
  };

  const handleRetryOfflineActions = async () => {
    try {
      await retryFailedActions();
      setTransferSuccess('Offline actions processed successfully');
      setTimeout(() => setTransferSuccess(null), 5000);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to process offline actions';
      setTransferError(errorMessage);
      setTimeout(() => setTransferError(null), 5000);
    }
  };

  const pendingActionsCount = offlineState?.pendingActions?.filter((a: any) => a.status === 'pending').length || 0;
  const failedActionsCount = offlineState?.pendingActions?.filter((a: any) => a.status === 'failed').length || 0;

  if (!userProfile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Authentication Required</h2>
          <p className="text-gray-600">Please log in to access your wallet</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-2xl font-bold text-gray-900">Wallet Dashboard</h1>
            
            {/* Offline actions toggle */}
            {(pendingActionsCount > 0 || failedActionsCount > 0) && (
              <button
                onClick={() => setShowOfflineQueue(!showOfflineQueue)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100"
              >
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                <span>
                  {pendingActionsCount + failedActionsCount} queued action{(pendingActionsCount + failedActionsCount) !== 1 ? 's' : ''}
                </span>
              </button>
            )}
          </div>
          
          <OfflineIndicator 
            isOffline={isOffline} 
            lastSyncAt={lastSyncAt}
            showPendingActions={false}
            onRetryActions={handleRetryOfflineActions}
          />
        </div>

        {/* Offline Action Queue */}
        {showOfflineQueue && (
          <div className="mb-6">
            <OfflineActionQueue />
          </div>
        )}

        {/* Error Display */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span className="text-red-800">{error}</span>
              <button
                onClick={clearError}
                className="ml-auto text-red-600 hover:text-red-800"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Success Message */}
        {transferSuccess && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-green-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span className="text-green-800">{transferSuccess}</span>
              <button
                onClick={() => setTransferSuccess(null)}
                className="ml-auto text-green-600 hover:text-green-800"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Transfer Error */}
        {transferError && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span className="text-red-800">{transferError}</span>
              <button
                onClick={() => setTransferError(null)}
                className="ml-auto text-red-600 hover:text-red-800"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Balance and Transfer */}
          <div className="lg:col-span-1 space-y-6">
            <BalanceCard
              balance={balance}
              isLoading={isLoading}
              isOffline={isOffline}
              onRefresh={handleRefreshBalance}
            />

            {/* Transfer Button */}
            <div className="text-center">
              <button
                onClick={() => setShowTransferForm(!showTransferForm)}
                className="w-full bg-blue-600 text-white py-3 px-6 rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isOffline && !balance}
              >
                {showTransferForm ? 'Hide Transfer Form' : 'Send Tokens'}
              </button>
              
              {isOffline && (
                <p className="text-sm text-gray-500 mt-2">
                  Transfers will be queued when offline
                </p>
              )}
            </div>

            {/* Transfer Form */}
            {showTransferForm && (
              <TransferForm
                onTransfer={handleTransfer}
                isLoading={isLoading}
                currentBalance={balance?.amount || 0}
                isOffline={isOffline}
              />
            )}
          </div>

          {/* Right Column - Transaction History */}
          <div className="lg:col-span-2 space-y-6">
            {/* Transaction Filter */}
            <TransactionFilter
              onFilterChange={handleFilterChange}
              isLoading={isLoading}
              disabled={isOffline}
            />

            {/* Transaction List */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Transaction History</h3>
                <div className="flex items-center gap-2">
                  {Object.keys(currentFilters).length > 0 && (
                    <span className="text-sm text-gray-500">
                      Filtered results
                    </span>
                  )}
                  {isOffline && (
                    <span className="text-sm text-orange-600 bg-orange-50 px-2 py-1 rounded">
                      Cached data
                    </span>
                  )}
                </div>
              </div>
              <TransactionList
                transactions={transactions}
                isLoading={isLoading}
                currentUserId={userProfile.id}
                onLoadMore={handleLoadMoreTransactions}
                hasMore={hasMoreTransactions && !isOffline}
                onTransactionClick={handleTransactionClick}
                onCancelTransaction={handleCancelTransaction}
                isOffline={isOffline}
              />
            </div>
          </div>
        </div>

        {/* Transaction Details Modal */}
        <TransactionDetailsModal
          transaction={selectedTransaction}
          isOpen={showTransactionDetails}
          onClose={() => {
            setShowTransactionDetails(false);
            setSelectedTransaction(null);
          }}
          currentUserId={userProfile.id}
          onCancelTransaction={handleCancelTransaction}
        />

        {/* Sync button for offline mode */}
        {isOffline && (
          <div className="fixed bottom-4 right-4">
            <button
              onClick={async () => {
                await fetchBalance();
                await fetchTransactionHistory();
              }}
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              {isLoading ? 'Syncing...' : 'Sync'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default WalletDashboard;