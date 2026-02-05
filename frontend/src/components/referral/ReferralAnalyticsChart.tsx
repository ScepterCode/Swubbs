import React from 'react';
import { ReferralAnalytics } from '../../types';

interface ReferralAnalyticsChartProps {
  analytics?: ReferralAnalytics;
}

const ReferralAnalyticsChart: React.FC<ReferralAnalyticsChartProps> = ({ analytics }) => {
  if (!analytics) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-32 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded mb-4"></div>
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex justify-between">
                <div className="h-3 bg-gray-200 rounded w-20"></div>
                <div className="h-3 bg-gray-200 rounded w-16"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const metrics = [
    {
      label: 'New Referrals',
      value: analytics.newReferrals,
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
        </svg>
      ),
      color: 'blue',
      bgColor: 'bg-blue-50',
    },
    {
      label: 'Active Referrals',
      value: analytics.activeReferrals,
      icon: (
        <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      color: 'green',
      bgColor: 'bg-green-50',
    },
    {
      label: 'Commission Earned',
      value: `₦${analytics.commissionEarned.toFixed(2)}`,
      icon: (
        <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
        </svg>
      ),
      color: 'yellow',
      bgColor: 'bg-yellow-50',
    },
  ];

  // Calculate conversion rate percentage
  const conversionPercentage = (analytics.conversionRate * 100).toFixed(1);

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-900">Analytics</h3>
        <div className="text-sm text-gray-500 capitalize">
          {analytics.period}
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        {metrics.map((metric, index) => (
          <div key={index} className={`${metric.bgColor} rounded-lg p-4`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-lg bg-white`}>
                  {metric.icon}
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900">{metric.label}</div>
                  <div className={`text-xl font-bold text-${metric.color}-600`}>
                    {metric.value}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Conversion Rate Visualization */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-900">Conversion Rate</span>
          <span className="text-sm font-bold text-purple-600">{conversionPercentage}%</span>
        </div>
        
        <div className="w-full bg-gray-200 rounded-full h-3">
          <div
            className="bg-gradient-to-r from-purple-500 to-purple-600 h-3 rounded-full transition-all duration-500"
            style={{ width: `${Math.min(analytics.conversionRate * 100, 100)}%` }}
          ></div>
        </div>
        
        <div className="text-xs text-gray-500 mt-1">
          {analytics.activeReferrals} of {analytics.newReferrals} referrals are active
        </div>
      </div>

      {/* Performance Insights */}
      <div className="space-y-3">
        {analytics.conversionRate > 0.5 && (
          <div className="flex items-start space-x-2 p-3 bg-green-50 rounded-lg">
            <svg className="w-4 h-4 text-green-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <div className="text-sm font-medium text-green-800">Great conversion rate!</div>
              <div className="text-xs text-green-700">
                Your referrals are highly engaged with {conversionPercentage}% conversion rate.
              </div>
            </div>
          </div>
        )}

        {analytics.newReferrals === 0 && (
          <div className="flex items-start space-x-2 p-3 bg-blue-50 rounded-lg">
            <svg className="w-4 h-4 text-blue-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <div className="text-sm font-medium text-blue-800">Start referring friends</div>
              <div className="text-xs text-blue-700">
                Share your referral link to start earning commissions this {analytics.period}.
              </div>
            </div>
          </div>
        )}

        {analytics.commissionEarned > 0 && (
          <div className="flex items-start space-x-2 p-3 bg-yellow-50 rounded-lg">
            <svg className="w-4 h-4 text-yellow-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
            </svg>
            <div>
              <div className="text-sm font-medium text-yellow-800">Earning commissions</div>
              <div className="text-xs text-yellow-700">
                You've earned ₦{analytics.commissionEarned.toFixed(2)} this {analytics.period}!
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top Performers */}
      {analytics.topPerformers && analytics.topPerformers.length > 0 && (
        <div className="mt-6 pt-4 border-t border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 mb-3">Top Performing Referrals</h4>
          <div className="space-y-2">
            {analytics.topPerformers.slice(0, 3).map((performer, index) => (
              <div key={performer.userId} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-xs font-medium text-blue-600">#{index + 1}</span>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-gray-900">
                      {performer.phone || `User ${performer.userId.slice(0, 8)}`}
                    </div>
                    <div className="text-xs text-gray-500">
                      {performer.referrals} referrals
                    </div>
                  </div>
                </div>
                <div className="text-sm font-semibold text-green-600">
                  ₦{performer.commissions.toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ReferralAnalyticsChart;