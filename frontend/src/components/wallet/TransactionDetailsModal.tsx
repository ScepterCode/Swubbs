import React from 'react';
import type { Transaction } from '../../types';

interface TransactionDetailsModalProps {
  transaction: Transaction | null;
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  onCancelTransaction?: (transactionId: string) => void;
}

const TransactionDetailsModal: React.FC<TransactionDetailsModalProps> = ({
  transaction,
  isOpen,
  onClose,
  currentUserId,
  onCancelTransaction
}) => {
  if (!isOpen || !transaction) return null;

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getTransactionDirection = () => {
    const isIncoming = transaction.toUserId === currentUserId;
    const isOutgoing = transaction.fromUserId === currentUserId;
    
    if (isIncoming) return 'incoming';
    if (isOutgoing) return 'outgoing';
    return 'neutral';
  };

  const getTransactionTitle = () => {
    const direction = getTransactionDirection();
    
    switch (transaction.type) {
      case 'transfer':
        if (direction === 'incoming') return 'Received Transfer';
        if (direction === 'outgoing') return 'Sent Transfer';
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

  const getStatusColor = (status: Transaction['status']) => {
    switch (status) {
      case 'pending':
        return 'text-yellow-600 bg-yellow-100';
      case 'completed':
        return 'text-green-600 bg-green-100';
      case 'failed':
        return 'text-red-600 bg-red-100';
      case 'cancelled':
        return 'text-gray-600 bg-gray-100';
      default:
        return 'text-gray-600 bg-gray-100';
    }
  };

  const canCancelTransaction = () => {
    return (
      transaction.status === 'pending' &&
      transaction.fromUserId === currentUserId &&
      transaction.type === 'transfer'
    );
  };

  const handleCancelTransaction = () => {
    if (onCancelTransaction && canCancelTransaction()) {
      onCancelTransaction(transaction.id);
      onClose();
    }
  };

  const direction = getTransactionDirection();
  const amountSign = direction === 'incoming' ? '+' : (direction === 'outgoing' ? '-' : '');
  const amountColor = direction === 'incoming' ? 'text-green-600' : (direction === 'outgoing' ? 'text-red-600' : 'text-gray-900');

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Transaction Details
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Amount and Status */}
          <div className="text-center">
            <div className={`text-3xl font-bold ${amountColor} mb-2`}>
              {amountSign}₦{formatAmount(transaction.amount)}
            </div>
            <div className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(transaction.status)}`}>
              {transaction.status.charAt(0).toUpperCase() + transaction.status.slice(1)}
            </div>
          </div>

          {/* Transaction Info */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">Type</span>
              <span className="text-sm font-medium text-gray-900">{getTransactionTitle()}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">Transaction ID</span>
              <span className="text-sm font-mono text-gray-900 truncate ml-2" title={transaction.id}>
                {transaction.id.slice(0, 8)}...
              </span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">Date</span>
              <span className="text-sm text-gray-900">{formatDate(transaction.createdAt)}</span>
            </div>

            {/* Recipient Phone (for transfers) */}
            {transaction.metadata?.recipient_phone && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-500">
                  {direction === 'outgoing' ? 'To' : 'From'}
                </span>
                <span className="text-sm text-gray-900">{String(transaction.metadata.recipient_phone)}</span>
              </div>
            )}

            {/* Description */}
            {transaction.metadata?.description && (
              <div className="flex justify-between items-start">
                <span className="text-sm text-gray-500">Description</span>
                <span className="text-sm text-gray-900 text-right ml-2">
                  {String(transaction.metadata.description)}
                </span>
              </div>
            )}

            {/* Pending Registration Info */}
            {transaction.metadata?.pending_registration && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-blue-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div>
                    <p className="text-sm font-medium text-blue-900">Invitation Sent</p>
                    <p className="text-xs text-blue-700">
                      The recipient will receive the funds when they sign up
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          {canCancelTransaction() && (
            <div className="pt-4 border-t border-gray-200">
              <button
                onClick={handleCancelTransaction}
                className="w-full px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                Cancel Transaction
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TransactionDetailsModal;