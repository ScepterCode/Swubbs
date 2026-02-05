import React, { useEffect, useState } from 'react';
import { useReferralStore } from '../../stores/referralStore';
import { useAuth } from '../../hooks/useAuth';
import { ReferralTreeNode } from '../../types';

const ReferralTree: React.FC = () => {
  const { user } = useAuth();
  const {
    referralTree,
    isLoading,
    error,
    fetchReferralTree,
    clearError,
  } = useReferralStore();

  const [maxDepth, setMaxDepth] = useState(3);
  const [expandedLevels, setExpandedLevels] = useState<Set<number>>(new Set([1]));

  useEffect(() => {
    if (user?.id) {
      fetchReferralTree(maxDepth);
    }
  }, [user?.id, maxDepth, fetchReferralTree]);

  const toggleLevel = (level: number) => {
    const newExpanded = new Set(expandedLevels);
    if (newExpanded.has(level)) {
      newExpanded.delete(level);
    } else {
      newExpanded.add(level);
    }
    setExpandedLevels(newExpanded);
  };

  const groupByLevel = (nodes: ReferralTreeNode[]) => {
    const grouped: { [key: number]: ReferralTreeNode[] } = {};
    nodes.forEach(node => {
      if (!grouped[node.level]) {
        grouped[node.level] = [];
      }
      grouped[node.level].push(node);
    });
    return grouped;
  };

  const getLevelColor = (level: number) => {
    switch (level) {
      case 1:
        return 'border-green-200 bg-green-50';
      case 2:
        return 'border-blue-200 bg-blue-50';
      case 3:
        return 'border-purple-200 bg-purple-50';
      default:
        return 'border-gray-200 bg-gray-50';
    }
  };

  const getLevelTextColor = (level: number) => {
    switch (level) {
      case 1:
        return 'text-green-800';
      case 2:
        return 'text-blue-800';
      case 3:
        return 'text-purple-800';
      default:
        return 'text-gray-800';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-32 mb-6"></div>
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="border border-gray-200 rounded-lg p-4">
                <div className="h-4 bg-gray-200 rounded w-24 mb-3"></div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[...Array(2)].map((_, j) => (
                    <div key={j} className="h-16 bg-gray-100 rounded"></div>
                  ))}
                </div>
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
          <h3 className="text-lg font-medium text-red-800 mb-2">Failed to load referral tree</h3>
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => {
              clearError();
              fetchReferralTree(maxDepth);
            }}
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const groupedNodes = groupByLevel(referralTree);
  const levels = Object.keys(groupedNodes).map(Number).sort();

  if (referralTree.length === 0) {
    return (
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900">Referral Tree</h2>
          <div className="flex items-center space-x-2">
            <label className="text-sm text-gray-600">Max Depth:</label>
            <select
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            >
              <option value={1}>1 Level</option>
              <option value={2}>2 Levels</option>
              <option value={3}>3 Levels</option>
              <option value={4}>4 Levels</option>
              <option value={5}>5 Levels</option>
            </select>
          </div>
        </div>

        <div className="text-center py-12">
          <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No referrals yet</h3>
          <p className="text-gray-600 mb-6">
            Start building your referral network by sharing your referral link.
          </p>
          <div className="text-sm text-gray-500">
            Your referral tree will show up to {maxDepth} levels of referrals.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Referral Tree</h2>
        <div className="flex items-center space-x-4">
          <div className="text-sm text-gray-600">
            {referralTree.length} total referrals
          </div>
          <div className="flex items-center space-x-2">
            <label className="text-sm text-gray-600">Max Depth:</label>
            <select
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            >
              <option value={1}>1 Level</option>
              <option value={2}>2 Levels</option>
              <option value={3}>3 Levels</option>
              <option value={4}>4 Levels</option>
              <option value={5}>5 Levels</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tree Visualization */}
      <div className="space-y-6">
        {levels.map((level) => (
          <div key={level} className={`border-2 rounded-lg p-4 ${getLevelColor(level)}`}>
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => toggleLevel(level)}
                className={`flex items-center space-x-2 font-semibold ${getLevelTextColor(level)}`}
              >
                <svg
                  className={`w-4 h-4 transform transition-transform ${
                    expandedLevels.has(level) ? 'rotate-90' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                <span>Level {level} Referrals</span>
                <span className="text-sm font-normal">
                  ({groupedNodes[level].length} {groupedNodes[level].length === 1 ? 'person' : 'people'})
                </span>
              </button>
              
              <div className={`text-sm font-medium ${getLevelTextColor(level)}`}>
                Total Commissions: ₦{groupedNodes[level].reduce((sum, node) => sum + node.totalCommissions, 0).toFixed(2)}
              </div>
            </div>

            {expandedLevels.has(level) && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {groupedNodes[level].map((node) => (
                  <div
                    key={node.referredId}
                    className="bg-white rounded-lg p-3 border border-gray-200 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                          <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {node.userPhone || `User ${node.referredId.slice(0, 8)}`}
                          </div>
                          <div className="text-xs text-gray-500">
                            {node.userRole && (
                              <span className="capitalize">{node.userRole}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-600">Joined:</span>
                        <span className="text-gray-900">{formatDate(node.createdAt)}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-600">Code:</span>
                        <span className="text-gray-900 font-mono">{node.referralCode}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-600">Commissions:</span>
                        <span className="text-green-600 font-semibold">
                          ₦{node.totalCommissions.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Tree Summary */}
      <div className="mt-6 pt-4 border-t border-gray-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
          <div className="p-3 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-600">
              {groupedNodes[1]?.length || 0}
            </div>
            <div className="text-sm text-gray-600">Direct Referrals</div>
          </div>
          
          <div className="p-3 bg-blue-50 rounded-lg">
            <div className="text-2xl font-bold text-blue-600">
              {referralTree.length}
            </div>
            <div className="text-sm text-gray-600">Total Network</div>
          </div>
          
          <div className="p-3 bg-purple-50 rounded-lg">
            <div className="text-2xl font-bold text-purple-600">
              ₦{referralTree.reduce((sum, node) => sum + node.totalCommissions, 0).toFixed(2)}
            </div>
            <div className="text-sm text-gray-600">Total Earned</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReferralTree;