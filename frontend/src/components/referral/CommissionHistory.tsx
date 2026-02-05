import React, { useEffect, useState } from 'react';
import { useReferralStore } from '../../stores/referralStore';
import { useAuth } from '../../hooks/useAuth';
import { Commission } from '../../types';

const CommissionHistory: React.FC = () => {
  const { user } = useAuth();
  const {
    commissionHistory,
    isLoading,
    error,
    currentPage,
    hasMoreCommissions,
    totalCommissionCount,
    fetchCommissionHistory,
    loadMoreCommissions,
    clearError,
  } = useReferralStore();

  const [levelFilter, setLevelFilter] = useState<number | undefined>(undefined);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  useEffect(() => {
    if (user?.id) {
      fetchCommissionHistory(1, levelFilter);
    }
  }, [user?.id, levelFilter, fetchCommissionHistory]);

  const handleLoadMore = async () => {
    if (hasMoreCommissions && !isLoadingMore) {
      setIsLoadingMore(true);
      try {
        await loadMoreCommissions();
      } finally {
        setIsLoadingMore(false);
      }
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return {
      date: date.toLocaleDateString(),
      time: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  };

  const getLevelColor = (level: number) => {
    switch (level) {
      case 1:
        return 'bg-green-100 text-green-800 border-green-200';
      case 2:
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 3:
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getLevelLabel = (level: number) => {
    switch (level) {
      case 1:
        return 'Level 1 (5%)';
      case 2:
        return 'Level 2 (3%)';
      case 3:
        return 'Level 3 (2%)';
      default:
        return `Level ${level}`;
    }
  };

  const totalEarnings = commissionHistory.reduce((sum, commission) => sum + commission.amount, 0);

  if (isLoading && commissionHistory.length === 0) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-gray-200 rounded"></div>
                  <div>
                    <div className="h-4 bg-gray-200 rounded w-32 mb-2"></div>
                    <div className="h-3 bg-gray-200 rounded w-24"></div>
                  </div>
                </div>
                <div className="h-6 bg-gray-200 rounded w-20"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="text-center py-8">
          <svg className="w-12 h-12 text-red-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
          <h3 className="text-lg font-medium text-red-800 mb-2">Failed to load commission history</h3>
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => {
              clearError();
              fetchCommissionHistory(1, levelFilter);
            }}
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Commission History</h2>
          <p className="text-sm text-gray-600 mt-1">
            {totalCommissionCount} total commissions • ₦{totalEarnings.toFixed(2)} earned
          </p>
        </div>

        {/* Level Filter */}
        <div className="flex items-center space-x-2">
          <label className="text-sm text-gray-600">Filter by level:</label>
          <select
            value={levelFilter || ''}
            onChange={(e) => setLevelFilter(e.target.value ? Number(e.target.value) : undefined)}
            className="border border-gray-300 rounded px-3 py-1 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">All Levels</option>
            <option value="1">Level 1 (5%)</option>
            <option value="2">Level 2 (3%)</option>
            <option value="3">Level 3 (2%)</option>
          </select>
        </div>
      </div>

      {commissionHistory.length === 0 ? (
        <div className="text-center py-12">
          <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {levelFilter ? `No Level ${levelFilter} commissions yet` : 'No commissions yet'}
          </h3>
          <p className="text-gray-600 mb-4">
            {levelFilter 
              ? `You haven't earned any Level ${levelFilter} commissions yet.`
              : 'Start earning commissions when your referrals make purchases.'
            }
          </p>
          {levelFilter && (
            <button
              onClick={() => setLevelFilter(undefined)}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              View all commissions
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Commission List */}
          <div className="space-y-3">
            {commissionHistory.map((commission) => {
              const { date, time } = formatDate(commission.createdAt);
              
              return (
                <div
                  key={commission.id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center space-x-4">
                    {/* Level Badge */}
                    <div className={`px-3 py-1 rounded-full text-xs font-medium border ${getLevelColor(commission.level)}`}>
                      {getLevelLabel(commission.level)}
                    </div>

                    {/* Commission Details */}
                    <div>
                      <div className="text-sm font-medium text-gray-900">
                        Commission Earned
                      </div>
                      <div className="text-xs text-gray-500">
                        {date} at {time}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        Transaction ID: {commission.transactionId.slice(0, 8)}...
                      </div>
                    </div>
                  </div>

                  {/* Amount */}
                  <div className="text-right">
                    <div className="text-lg font-bold text-green-600">
                      +₦{commission.amount.toFixed(2)}
                    </div>
                    <div className="text-xs text-gray-500">
                      Level {commission.level}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Load More Button */}
          {hasMoreCommissions && (
            <div className="mt-6 text-center">
              <button
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoadingMore ? (
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    <span>Loading...</span>
                  </div>
                ) : (
                  `Load More (${totalCommissionCount - commissionHistory.length} remaining)`
                )}
              </button>
            </div>
          )}

          {/* Summary Stats */}
          <div className="mt-6 pt-4 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <div className="text-xl font-bold text-green-600">
                  {commissionHistory.filter(c => c.level === 1).length}
                </div>
                <div className="text-sm text-gray-600">Level 1 Commissions</div>
                <div className="text-xs text-gray-500">
                  ₦{commissionHistory.filter(c => c.level === 1).reduce((sum, c) => sum + c.amount, 0).toFixed(2)}
                </div>
              </div>

              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <div className="text-xl font-bold text-blue-600">
                  {commissionHistory.filter(c => c.level === 2).length}
                </div>
                <div className="text-sm text-gray-600">Level 2 Commissions</div>
                <div className="text-xs text-gray-500">
                  ₦{commissionHistory.filter(c => c.level === 2).reduce((sum, c) => sum + c.amount, 0).toFixed(2)}
                </div>
              </div>

              <div className="text-center p-3 bg-purple-50 rounded-lg">
                <div className="text-xl font-bold text-purple-600">
                  {commissionHistory.filter(c => c.level === 3).length}
                </div>
                <div className="text-sm text-gray-600">Level 3 Commissions</div>
                <div className="text-xs text-gray-500">
                  ₦{commissionHistory.filter(c => c.level === 3).reduce((sum, c) => sum + c.amount, 0).toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CommissionHistory;