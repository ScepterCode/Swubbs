import React, { useEffect, useState } from 'react';
import { useReferralStore } from '../../stores/referralStore';
import { useAuth } from '../../hooks/useAuth';
import { ReferralAnalytics } from '../../types';

const ReferralPerformanceAnalytics: React.FC = () => {
  const { user } = useAuth();
  const { dashboardData, isLoading, error, fetchDashboardData } = useReferralStore();
  const [selectedPeriod, setSelectedPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [analytics, setAnalytics] = useState<ReferralAnalytics | null>(null);

  useEffect(() => {
    if (user?.id) {
      fetchDashboardData();
    }
  }, [user?.id, fetchDashboardData]);

  useEffect(() => {
    if (dashboardData?.analytics) {
      setAnalytics(dashboardData.analytics);
    }
  }, [dashboardData]);

  const calculateGrowthRate = () => {
    if (!analytics || !dashboardData?.stats) return 0;
    
    // Simple growth calculation based on this month vs total
    const thisMonthCommissions = dashboardData.stats.thisMonthCommissions;
    const totalCommissions = dashboardData.stats.totalCommissions;
    
    if (totalCommissions === 0) return 0;
    
    return ((thisMonthCommissions / totalCommissions) * 100);
  };

  const getPerformanceInsights = () => {
    if (!analytics || !dashboardData?.stats) return [];

    const insights = [];
    
    // Conversion rate insight
    if (analytics.conversionRate > 0.3) {
      insights.push({
        type: 'success',
        title: 'Excellent Conversion Rate',
        message: `Your ${(analytics.conversionRate * 100).toFixed(1)}% conversion rate is above average!`,
        icon: '🎯',
      });
    } else if (analytics.conversionRate > 0.1) {
      insights.push({
        type: 'info',
        title: 'Good Conversion Rate',
        message: `Your ${(analytics.conversionRate * 100).toFixed(1)}% conversion rate shows potential for growth.`,
        icon: '📈',
      });
    } else if (analytics.newReferrals > 0) {
      insights.push({
        type: 'warning',
        title: 'Improve Conversion',
        message: 'Focus on engaging your referrals to increase their activity.',
        icon: '💡',
      });
    }

    // Activity insight
    if (analytics.newReferrals > 5) {
      insights.push({
        type: 'success',
        title: 'Great Referral Activity',
        message: `You've referred ${analytics.newReferrals} new users this ${analytics.period}!`,
        icon: '🚀',
      });
    } else if (analytics.newReferrals > 0) {
      insights.push({
        type: 'info',
        title: 'Keep Growing',
        message: 'Share your referral link more to increase your network.',
        icon: '🌱',
      });
    }

    // Earnings insight
    if (analytics.commissionEarned > 100) {
      insights.push({
        type: 'success',
        title: 'Strong Earnings',
        message: `₦${analytics.commissionEarned.toFixed(2)} earned this ${analytics.period}!`,
        icon: '💰',
      });
    }

    return insights;
  };

  const insights = getPerformanceInsights();
  const growthRate = calculateGrowthRate();

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-200 rounded"></div>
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
          <h3 className="text-lg font-medium text-red-800 mb-2">Failed to load analytics</h3>
          <p className="text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!analytics || !dashboardData) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="text-center py-8">
          <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No analytics data</h3>
          <p className="text-gray-600">Start referring users to see your performance analytics.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Performance Analytics</h2>
        <div className="flex items-center space-x-2">
          <label className="text-sm text-gray-600">Period:</label>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as 'daily' | 'weekly' | 'monthly')}
            className="border border-gray-300 rounded px-3 py-1 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      </div>

      {/* Key Performance Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-blue-800">Conversion Rate</div>
              <div className="text-2xl font-bold text-blue-600">
                {(analytics.conversionRate * 100).toFixed(1)}%
              </div>
            </div>
            <div className="text-blue-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </div>
          <div className="text-xs text-blue-700 mt-1">
            {analytics.activeReferrals} of {analytics.newReferrals} active
          </div>
        </div>

        <div className="p-4 bg-gradient-to-r from-green-50 to-green-100 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-green-800">Growth Rate</div>
              <div className="text-2xl font-bold text-green-600">
                {growthRate.toFixed(1)}%
              </div>
            </div>
            <div className="text-green-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
          </div>
          <div className="text-xs text-green-700 mt-1">
            This month vs total
          </div>
        </div>

        <div className="p-4 bg-gradient-to-r from-purple-50 to-purple-100 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-purple-800">Network Size</div>
              <div className="text-2xl font-bold text-purple-600">
                {dashboardData.stats.totalReferrals}
              </div>
            </div>
            <div className="text-purple-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
          </div>
          <div className="text-xs text-purple-700 mt-1">
            Total referrals
          </div>
        </div>

        <div className="p-4 bg-gradient-to-r from-yellow-50 to-yellow-100 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-yellow-800">Avg. Commission</div>
              <div className="text-2xl font-bold text-yellow-600">
                ₦{analytics.activeReferrals > 0 ? (analytics.commissionEarned / analytics.activeReferrals).toFixed(2) : '0.00'}
              </div>
            </div>
            <div className="text-yellow-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
              </svg>
            </div>
          </div>
          <div className="text-xs text-yellow-700 mt-1">
            Per active referral
          </div>
        </div>
      </div>

      {/* Performance Insights */}
      {insights.length > 0 && (
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Performance Insights</h3>
          <div className="space-y-3">
            {insights.map((insight, index) => (
              <div
                key={index}
                className={`p-4 rounded-lg border-l-4 ${
                  insight.type === 'success'
                    ? 'bg-green-50 border-green-400'
                    : insight.type === 'warning'
                    ? 'bg-yellow-50 border-yellow-400'
                    : 'bg-blue-50 border-blue-400'
                }`}
              >
                <div className="flex items-start space-x-3">
                  <span className="text-2xl">{insight.icon}</span>
                  <div>
                    <h4 className={`font-medium ${
                      insight.type === 'success'
                        ? 'text-green-800'
                        : insight.type === 'warning'
                        ? 'text-yellow-800'
                        : 'text-blue-800'
                    }`}>
                      {insight.title}
                    </h4>
                    <p className={`text-sm mt-1 ${
                      insight.type === 'success'
                        ? 'text-green-700'
                        : insight.type === 'warning'
                        ? 'text-yellow-700'
                        : 'text-blue-700'
                    }`}>
                      {insight.message}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      <div className="bg-gray-50 rounded-lg p-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Recommendations</h3>
        <div className="space-y-2">
          {analytics.conversionRate < 0.2 && (
            <div className="flex items-start space-x-2">
              <svg className="w-4 h-4 text-blue-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm text-gray-700">
                <strong>Improve engagement:</strong> Follow up with your referrals to help them get started with the platform.
              </p>
            </div>
          )}
          
          {analytics.newReferrals < 3 && (
            <div className="flex items-start space-x-2">
              <svg className="w-4 h-4 text-blue-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z" />
              </svg>
              <p className="text-sm text-gray-700">
                <strong>Increase sharing:</strong> Share your referral link on social media and with friends to grow your network.
              </p>
            </div>
          )}
          
          <div className="flex items-start space-x-2">
            <svg className="w-4 h-4 text-blue-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            <p className="text-sm text-gray-700">
              <strong>Optimize timing:</strong> Share your referral link when people are most likely to sign up, like during promotions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReferralPerformanceAnalytics;