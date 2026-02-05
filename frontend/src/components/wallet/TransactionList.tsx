import React, { useEffect, useRef, useCallback } from 'react';
import type { Transaction } from '../../types';

interface TransactionListProps {
  transactions: Transaction[];
  isLoading: boolean;
  currentUserId: string;
  onLoadMore?: () => void;
  hasMore?: boolean;
  onTransactionClick?: (transaction: Transaction) => void;
  onCancelTransaction?: (transactionId: string) => void;
}

const TransactionList: React.FC<TransactionListProps> = ({ 
  transactions, 
  isLoading, 
  currentUserId,
  onLoadMore,
  hasMore = false,
  onTransactionClick,
  onCancelTransaction
}) => {
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Infinite scroll implementation
  const handleObserver = useCallback((entries: IntersectionObserverEntry[]) => {
    const target = entries[0];
    if (target?.isIntersecting && hasMore && !isLoading && onLoadMore) {
      onLoadMore();
    }
  }, [hasMore, isLoading, onLoadMore]);

  useEffect(() => {
    const option = {
      root: null,
      rootMargin: '20px',
      threshold: 0
    };
    const observer = new IntersectionObserver(handleObserver, option);
    if (loadMoreRef.current) observer.observe(loadMoreRef.current);
    
    return () => {
      if (loadMoreRef.current) observer.unobserve(loadMoreRef.current);
    };
  }, [handleObserver]);
  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return date.toLocaleTimeString('en-NG', { 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString('en-NG');
    }
  };

  const getTransactionIcon = (transaction: Transaction) => {
    const isIncoming = transaction.toUserId === currentUserId;
    const isOutgoing = transaction.fromUserId === currentUserId;
    
    switch (transaction.type) {
      case 'transfer':
        if (isIncoming) {
          return (
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
            </div>
          );
        } else if (isOutgoing) {
          return (
            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
              </svg>
            </div>
          );
        }
        break;
      case 'commission':
        return (
          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
            <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
            </svg>
          </div>
        );
      case 'purchase':
        return (
          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </div>
        );
      case 'crypto_swap':
        return (
          <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
            <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
            </svg>
          </div>
        );
    }
  };

  const getTransactionTitle = (transaction: Transaction) => {
    const isIncoming = transaction.toUserId === currentUserId;
    const isOutgoing = transaction.fromUserId === currentUserId;
    
    switch (transaction.type) {
      case 'transfer':
        if (isIncoming) return 'Received Transfer';
        if (isOutgoing) return 'Sent Transfer';
        return 'Transfer';
      case 'commission':
        return 'Referral Commission';
      case 'purchase':
        return 'Purchase';
      case 'crypto_swap':
        return 'Crypto Swap';
      default:
        return 'Transaction';
    }
  };

  const getAmountDisplay = (transaction: Transaction) => {
    const isIncoming = transaction.toUserId === currentUserId;
    const isOutgoing = transaction.fromUserId === currentUserId;
    const sign = isIncoming ? '+' : (isOutgoing ? '-' : '');
    const colorClass = isIncoming ? 'text-green-600' : (isOutgoing ? 'text-red-600' : 'text-gray-900');
    
    return (
      <span className={`font-semibold ${colorClass}`}>
        {sign}₦{formatAmount(transaction.amount)}
      </span>
    );
  };

  const canCancelTransaction = (transaction: Transaction) => {
    return (
      transaction.status === 'pending' &&
      transaction.fromUserId === currentUserId &&
      transaction.type === 'transfer'
    );
  };

  const handleTransactionClick = (transaction: Transaction) => {
    if (onTransactionClick) {
      onTransactionClick(transaction);
    }
  };

  const handleCancelClick = (e: React.MouseEvent, transactionId: string) => {
    e.stopPropagation(); // Prevent triggering the transaction click
    if (onCancelTransaction) {
      onCancelTransaction(transactionId);
    }
  };

  const getStatusBadge = (status: Transaction['status']) => {
    const statusConfig = {
      pending: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: 'Pending' },
      completed: { bg: 'bg-green-100', text: 'text-green-800', label: 'Completed' },
      failed: { bg: 'bg-red-100', text: 'text-red-800', label: 'Failed' },
      cancelled: { bg: 'bg-gray-100', text: 'text-gray-800', label: 'Cancelled' },
    };
    
    const config = statusConfig[status];
    
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    );
  };

  if (isLoading && transactions.length === 0) {
    return (
      <div className="space-y-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="animate-pulse flex items-center space-x-4 p-4 bg-white rounded-lg">
            <div className="w-10 h-10 bg-gray-200 rounded-full"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-3 bg-gray-200 rounded w-1/3"></div>
            </div>
            <div className="h-4 bg-gray-200 rounded w-20"></div>
          </div>
        ))}
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-lg">
        <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
        <h3 className="text-lg font-medium text-gray-900 mb-2">No transactions yet</h3>
        <p className="text-gray-500">Your transaction history will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {transactions.map((transaction) => (
        <div 
          key={transaction.id} 
          className="bg-white rounded-lg p-4 shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => handleTransactionClick(transaction)}
        >
          <div className="flex items-center space-x-4">
            {getTransactionIcon(transaction)}
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {getTransactionTitle(transaction)}
                </p>
                <div className="flex items-center space-x-2">
                  {getAmountDisplay(transaction)}
                  {canCancelTransaction(transaction) && (
                    <button
                      onClick={(e) => handleCancelClick(e, transaction.id)}
                      className="text-xs text-red-600 hover:text-red-800 px-2 py-1 rounded border border-red-200 hover:border-red-300 transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              
              <div className="flex items-center justify-between mt-1">
                <p className="text-sm text-gray-500">
                  {formatDate(transaction.createdAt)}
                </p>
                {getStatusBadge(transaction.status)}
              </div>
              
              {transaction.metadata?.description && (
                <p className="text-xs text-gray-400 mt-1 truncate">
                  {String(transaction.metadata.description)}
                </p>
              )}

              {/* Show recipient phone for pending transfers */}
              {transaction.metadata?.recipient_phone && transaction.status === 'pending' && (
                <p className="text-xs text-blue-600 mt-1">
                  To: {String(transaction.metadata.recipient_phone)}
                  {transaction.metadata?.pending_registration && (
                    <span className="text-gray-500 ml-1">(Invitation sent)</span>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      ))}
      
      {/* Infinite scroll trigger */}
      {hasMore && (
        <div ref={loadMoreRef} className="text-center py-4">
          {isLoading ? (
            <div className="flex items-center justify-center space-x-2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
              <span className="text-sm text-gray-500">Loading more...</span>
            </div>
          ) : (
            <button
              onClick={onLoadMore}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Load More
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default TransactionList;