import React, { useState, useEffect } from 'react';
import { offlineService, OfflineAction, OfflineState } from '../../services/offlineService';

interface OfflineActionQueueProps {
  className?: string;
}

const OfflineActionQueue: React.FC<OfflineActionQueueProps> = ({ className = '' }) => {
  const [offlineState, setOfflineState] = useState<OfflineState>(offlineService.getState());
  const [isExpanded, setIsExpanded] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const unsubscribe = offlineService.subscribe(setOfflineState);
    return unsubscribe;
  }, []);

  const pendingActions = offlineState.pendingActions.filter(a => a.status === 'pending');
  const failedActions = offlineState.pendingActions.filter(a => a.status === 'failed');
  const completedActions = offlineState.pendingActions.filter(a => a.status === 'completed');

  const handleProcessActions = async () => {
    if (isProcessing) return;
    
    setIsProcessing(true);
    try {
      await offlineService.processPendingActions();
    } catch (error) {
      console.error('Failed to process actions:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClearCompleted = () => {
    offlineService.clearCompletedActions();
  };

  const handleClearFailed = () => {
    offlineService.clearFailedActions();
  };

  const getActionIcon = (type: OfflineAction['type']) => {
    switch (type) {
      case 'transfer':
        return '💸';
      case 'balance_sync':
        return '🔄';
      case 'transaction_retry':
        return '🔁';
      default:
        return '📋';
    }
  };

  const getActionDescription = (action: OfflineAction) => {
    switch (action.type) {
      case 'transfer':
        return `Transfer ₦${action.data.amount} to ${action.data.toPhone}`;
      case 'balance_sync':
        return 'Sync wallet balance';
      case 'transaction_retry':
        return `Retry transaction ${action.data.transactionId?.slice(-8)}`;
      default:
        return `${action.type} action`;
    }
  };

  const getStatusColor = (status: OfflineAction['status']) => {
    switch (status) {
      case 'pending':
        return 'text-blue-600 bg-blue-50';
      case 'failed':
        return 'text-red-600 bg-red-50';
      case 'completed':
        return 'text-green-600 bg-green-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    
    return date.toLocaleDateString();
  };

  // Don't show if no actions
  if (offlineState.pendingActions.length === 0) {
    return null;
  }

  return (
    <div className={`bg-white border border-gray-200 rounded-lg shadow-sm ${className}`}>
      {/* Header */}
      <div 
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse" />
          <div>
            <h3 className="font-medium text-gray-900">Offline Actions</h3>
            <p className="text-sm text-gray-500">
              {pendingActions.length} pending, {failedActions.length} failed, {completedActions.length} completed
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {(pendingActions.length > 0 || failedActions.length > 0) && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleProcessActions();
              }}
              disabled={isProcessing || !offlineState.isOnline}
              className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isProcessing ? 'Processing...' : 'Process Now'}
            </button>
          )}
          
          <svg
            className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-gray-200">
          {/* Action controls */}
          <div className="flex items-center justify-between p-4 bg-gray-50">
            <div className="text-sm text-gray-600">
              Actions will be processed automatically when connection is restored
            </div>
            
            <div className="flex gap-2">
              {completedActions.length > 0 && (
                <button
                  onClick={handleClearCompleted}
                  className="text-sm text-gray-600 hover:text-gray-800 underline"
                >
                  Clear completed
                </button>
              )}
              {failedActions.length > 0 && (
                <button
                  onClick={handleClearFailed}
                  className="text-sm text-red-600 hover:text-red-800 underline"
                >
                  Clear failed
                </button>
              )}
            </div>
          </div>

          {/* Actions list */}
          <div className="max-h-64 overflow-y-auto">
            {offlineState.pendingActions.map((action) => (
              <div key={action.id} className="flex items-center gap-3 p-4 border-b border-gray-100 last:border-b-0">
                <div className="text-lg">{getActionIcon(action.type)}</div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {getActionDescription(action)}
                    </p>
                    <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(action.status)}`}>
                      {action.status}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                    <span>{formatTimestamp(action.timestamp)}</span>
                    {action.retryCount > 0 && (
                      <span>Retries: {action.retryCount}/{action.maxRetries}</span>
                    )}
                  </div>
                </div>

                {action.status === 'failed' && (
                  <button
                    onClick={() => {
                      // Reset retry count and try again
                      action.retryCount = 0;
                      action.status = 'pending';
                      handleProcessActions();
                    }}
                    className="text-sm text-blue-600 hover:text-blue-800 underline"
                  >
                    Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OfflineActionQueue;