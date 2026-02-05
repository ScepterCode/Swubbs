import React from 'react';
import { Commission } from '../../types';

interface RecentCommissionsProps {
  commissions: Commission[];
}

const RecentCommissions: React.FC<RecentCommissionsProps> = ({ commissions }) => {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) {
      return 'Just now';
    } else if (diffInHours < 24) {
      return `${diffInHours}h ago`;
    } else if (diffInHours < 48) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString();
    }
  };

  const getLevelColor = (level: number) => {
    switch (level) {
      case 1:
        return 'bg-green-100 text-green-800';
      case 2:
        return 'bg-blue-100 text-blue-800';
      case 3:
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getLevelLabel = (level: number) => {
    switch (level) {
      case 1:
        return 'L1 (5%)';
      case 2:
        return 'L2 (3%)';
      case 3:
        return 'L3 (2%)';
      default:
        return `L${level}`;
    }
  };

  if (commissions.length === 0) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Commissions</h3>
        <div className="text-center py-8">
          <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
          </svg>
          <h4 className="text-lg font-medium text-gray-900 mb-2">No commissions yet</h4>
          <p className="text-sm text-gray-600">
            Start earning commissions when your referrals make purchases.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Recent Commissions</h3>
        <div className="text-sm text-gray-500">
          Last {commissions.length} transactions
        </div>
      </div>

      <div className="space-y-3">
        {commissions.map((commission) => (
          <div
            key={commission.id}
            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <div className="flex items-center space-x-3">
              {/* Level Badge */}
              <div className={`px-2 py-1 rounded-full text-xs font-medium ${getLevelColor(commission.level)}`}>
                {getLevelLabel(commission.level)}
              </div>
              
              {/* Commission Details */}
              <div>
                <div className="text-sm font-medium text-gray-900">
                  Commission Earned
                </div>
                <div className="text-xs text-gray-500">
                  {formatDate(commission.createdAt)}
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
        ))}
      </div>

      {/* Summary */}
      <div className="mt-4 pt-4 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium text-gray-900">
            Total from recent commissions
          </div>
          <div className="text-lg font-bold text-green-600">
            ₦{commissions.reduce((sum, c) => sum + c.amount, 0).toFixed(2)}
          </div>
        </div>
      </div>

      {/* View All Link */}
      <div className="mt-4 text-center">
        <button className="text-blue-600 text-sm hover:text-blue-700 font-medium">
          View All Commission History →
        </button>
      </div>
    </div>
  );
};

export default RecentCommissions;