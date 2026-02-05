import React, { useEffect, useState } from 'react';
import { useReferralStore } from '../../stores/referralStore';
import { useAuth } from '../../hooks/useAuth';
import ReferralStatsCard from './ReferralStatsCard';
import ReferralEarningsCard from './ReferralEarningsCard';
import ReferralLinkGenerator from './ReferralLinkGenerator';
import ReferralAnalyticsChart from './ReferralAnalyticsChart';
import RecentCommissions from './RecentCommissions';

const ReferralDashboard: React.FC = () => {
  const { user } = useAuth();
  const {
    dashboardData,
    isLoading,
    error,
    fetchDashboardData,
    subscribeToUpdates,
    clearError,
  } = useReferralStore();

  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (user?.id) {
      fetchDashboardData();
      
      // Subscribe to real-time updates
      const unsubscribe = subscribeToUpdates(user.id);
      
      return unsubscribe;
    }
  }, [user?.id, fetchDashboardData, subscribeToUpdates]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchDashboardData();
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading && !dashboardData) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-64 mb-6"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="bg-white rounded-lg p-6 shadow-sm">
                  <div className="h-4 bg-gray-200 rounded w-24 mb-4"></div>
                  <div className="h-8 bg-gray-200 rounded w-32 mb-2"></div>
                  <div className="h-3 bg-gray-200 rounded w-20"></div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-lg p-6 shadow-sm h-64"></div>
              <div className="bg-white rounded-lg p-6 shadow-sm h-64"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <div className="text-red-600 mb-4">
              <svg className="w-12 h-12 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-red-800 mb-2">Failed to load referral dashboard</h3>
            <p className="text-red-600 mb-4">{error}</p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {isRefreshing ? 'Retrying...' : 'Try Again'}
              </button>
              <button
                onClick={clearError}
                className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Referral Dashboard</h1>
            <p className="text-gray-600 mt-1">Track your referrals and earnings</p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
          >
            <svg 
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          <ReferralStatsCard stats={dashboardData?.stats} />
          <ReferralEarningsCard earnings={dashboardData?.earnings} />
          <ReferralLinkGenerator 
            referralCode={dashboardData?.referralCode}
            referralLink={dashboardData?.referralLink}
          />
        </div>

        {/* Analytics and Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <ReferralAnalyticsChart analytics={dashboardData?.analytics} />
          <RecentCommissions commissions={dashboardData?.recentCommissions || []} />
        </div>

        {/* Performance Insights */}
        {dashboardData?.analytics && (
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Performance Insights</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <div className="text-2xl font-bold text-blue-600">
                  {(dashboardData.analytics.conversionRate * 100).toFixed(1)}%
                </div>
                <div className="text-sm text-gray-600">Conversion Rate</div>
                <div className="text-xs text-gray-500 mt-1">
                  {dashboardData.analytics.activeReferrals} of {dashboardData.analytics.newReferrals} active
                </div>
              </div>
              
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <div className="text-2xl font-bold text-green-600">
                  ₦{dashboardData.analytics.commissionEarned.toFixed(2)}
                </div>
                <div className="text-sm text-gray-600">This {dashboardData.analytics.period}</div>
                <div className="text-xs text-gray-500 mt-1">
                  Commission earned
                </div>
              </div>
              
              <div className="text-center p-4 bg-purple-50 rounded-lg">
                <div className="text-2xl font-bold text-purple-600">
                  {dashboardData.stats?.totalReferrals || 0}
                </div>
                <div className="text-sm text-gray-600">Total Referrals</div>
                <div className="text-xs text-gray-500 mt-1">
                  All time
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReferralDashboard;