import React from 'react';
import { Balance } from '../../types';

interface BalanceCardProps {
  balance: Balance | null;
  isLoading: boolean;
  isOffline: boolean;
  onRefresh: () => void;
}

const BalanceCard: React.FC<BalanceCardProps> = ({ 
  balance, 
  isLoading, 
  isOffline, 
  onRefresh 
}) => {
  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <div className="bg-gradient-to-br from-blue-600 to-purple-700 rounded-2xl p-6 text-white shadow-lg">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Wallet Balance</h2>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className={`p-2 rounded-full transition-colors ${
            isLoading 
              ? 'bg-white/20 cursor-not-allowed' 
              : 'bg-white/10 hover:bg-white/20 active:bg-white/30'
          }`}
          aria-label="Refresh balance"
        >
          <svg 
            className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} 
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
        </button>
      </div>

      <div className="space-y-2">
        {isLoading && !balance ? (
          <div className="animate-pulse">
            <div className="h-8 bg-white/20 rounded w-32 mb-2"></div>
            <div className="h-4 bg-white/10 rounded w-24"></div>
          </div>
        ) : balance ? (
          <>
            <div className="text-3xl font-bold">
              ₦{formatAmount(balance.amount)}
            </div>
            <div className="text-sm text-white/80">
              Swubs Tokens
            </div>
          </>
        ) : (
          <div className="text-center py-4">
            <div className="text-white/80 mb-2">Unable to load balance</div>
            <button
              onClick={onRefresh}
              className="text-sm bg-white/20 hover:bg-white/30 px-4 py-2 rounded-lg transition-colors"
            >
              Try Again
            </button>
          </div>
        )}
      </div>

      {isOffline && (
        <div className="mt-4 flex items-center gap-2 text-sm text-yellow-200">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          Showing cached balance
        </div>
      )}
    </div>
  );
};

export default BalanceCard;