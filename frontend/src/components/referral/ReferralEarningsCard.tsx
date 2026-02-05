import React from 'react';
import { ReferralEarnings } from '../../types';

interface ReferralEarningsCardProps {
  earnings?: ReferralEarnings;
}

const ReferralEarningsCard: React.FC<ReferralEarningsCardProps> = ({ earnings }) => {
  if (!earnings) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-24 mb-4"></div>
          <div className="h-8 bg-gray-200 rounded w-32 mb-2"></div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex justify-between">
                <div className="h-3 bg-gray-200 rounded w-16"></div>
                <div className="h-3 bg-gray-200 rounded w-20"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const levelEarnings = [
    {
      level: 1,
      label: 'Level 1 (5%)',
      amount: earnings.level1Earnings,
      color: 'green',
      description: 'Direct referrals',
    },
    {
      level: 2,
      label: 'Level 2 (3%)',
      amount: earnings.level2Earnings,
      color: 'blue',
      description: 'Second level',
    },
    {
      level: 3,
      label: 'Level 3 (2%)',
      amount: earnings.level3Earnings,
      color: 'purple',
      description: 'Third level',
    },
  ];

  const maxEarning = Math.max(earnings.level1Earnings, earnings.level2Earnings, earnings.level3Earnings);

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Earnings Breakdown</h3>
        <div className="text-sm text-gray-500">
          Multi-level
        </div>
      </div>

      {/* Total Earnings */}
      <div className="mb-6 p-4 bg-gradient-to-r from-green-50 to-blue-50 rounded-lg">
        <div className="text-center">
          <div className="text-3xl font-bold text-gray-900">
            ₦{earnings.totalEarnings.toFixed(2)}
          </div>
          <div className="text-sm text-gray-600 mt-1">Total Earnings</div>
        </div>
      </div>

      {/* Level Breakdown */}
      <div className="space-y-4">
        {levelEarnings.map((level) => (
          <div key={level.level} className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className={`w-3 h-3 rounded-full bg-${level.color}-500`}></div>
                <span className="text-sm font-medium text-gray-900">{level.label}</span>
              </div>
              <span className="text-sm font-semibold text-gray-900">
                ₦{level.amount.toFixed(2)}
              </span>
            </div>
            
            {/* Progress Bar */}
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className={`bg-${level.color}-500 h-2 rounded-full transition-all duration-300`}
                style={{
                  width: maxEarning > 0 ? `${(level.amount / maxEarning) * 100}%` : '0%',
                }}
              ></div>
            </div>
            
            <div className="text-xs text-gray-500">{level.description}</div>
          </div>
        ))}
      </div>

      {/* Pending Payouts */}
      {earnings.pendingPayouts > 0 && (
        <div className="mt-6 pt-4 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <svg className="w-4 h-4 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm font-medium text-gray-900">Pending Payouts</span>
            </div>
            <span className="text-sm font-semibold text-yellow-600">
              ₦{earnings.pendingPayouts.toFixed(2)}
            </span>
          </div>
          <div className="text-xs text-gray-500 mt-1">
            Commissions awaiting payout
          </div>
        </div>
      )}

      {/* Commission Rate Info */}
      <div className="mt-6 p-3 bg-blue-50 rounded-lg">
        <div className="text-xs text-blue-800 font-medium mb-1">Commission Structure</div>
        <div className="text-xs text-blue-700 space-y-1">
          <div>• Level 1: 5% from direct referrals</div>
          <div>• Level 2: 3% from their referrals</div>
          <div>• Level 3: 2% from third level</div>
        </div>
      </div>

      {/* Performance Tip */}
      {earnings.totalEarnings === 0 && (
        <div className="mt-4 p-3 bg-yellow-50 rounded-lg">
          <div className="flex items-start space-x-2">
            <svg className="w-4 h-4 text-yellow-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <div className="text-sm font-medium text-yellow-800">Start earning commissions</div>
              <div className="text-xs text-yellow-700 mt-1">
                Share your referral link and earn when your referrals make purchases!
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReferralEarningsCard;