import React from 'react';
import { ReferralStats } from '../../types';

interface ReferralStatsCardProps {
  stats?: ReferralStats;
}

const ReferralStatsCard: React.FC<ReferralStatsCardProps> = ({ stats }) => {
  if (!stats) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-24 mb-4"></div>
          <div className="h-8 bg-gray-200 rounded w-32 mb-2"></div>
          <div className="h-3 bg-gray-200 rounded w-20"></div>
        </div>
      </div>
    );
  }

  const statsItems = [
    {
      label: 'Total Referrals',
      value: stats.totalReferrals,
      icon: (
        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
      color: 'blue',
    },
    {
      label: 'Direct Referrals',
      value: stats.directReferrals,
      icon: (
        <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
      color: 'green',
    },
    {
      label: 'Active Referrals',
      value: stats.activeReferrals,
      icon: (
        <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      color: 'purple',
    },
  ];

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Referral Stats</h3>
        <div className="text-sm text-gray-500">
          All time
        </div>
      </div>

      <div className="space-y-4">
        {statsItems.map((item, index) => (
          <div key={index} className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg bg-${item.color}-50`}>
                {item.icon}
              </div>
              <div>
                <div className="text-sm font-medium text-gray-900">{item.label}</div>
              </div>
            </div>
            <div className={`text-2xl font-bold text-${item.color}-600`}>
              {item.value.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Commission Summary */}
      <div className="mt-6 pt-4 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium text-gray-900">Total Commissions</div>
          <div className="text-xl font-bold text-green-600">
            ₦{stats.totalCommissions.toFixed(2)}
          </div>
        </div>
        <div className="flex items-center justify-between mt-2">
          <div className="text-sm text-gray-600">This Month</div>
          <div className="text-lg font-semibold text-green-600">
            ₦{stats.thisMonthCommissions.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Growth Indicator */}
      {stats.thisMonthCommissions > 0 && (
        <div className="mt-4 p-3 bg-green-50 rounded-lg">
          <div className="flex items-center space-x-2">
            <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
            <span className="text-sm font-medium text-green-800">
              Earning commissions this month!
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReferralStatsCard;