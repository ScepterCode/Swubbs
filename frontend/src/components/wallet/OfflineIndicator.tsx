import React, { useState, useEffect } from 'react';
import { offlineService, OfflineState } from '../../services/offlineService';

interface OfflineIndicatorProps {
  isOffline?: boolean;
  lastSyncAt?: string | null;
  showPendingActions?: boolean;
  onRetryActions?: () => void;
}

const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ 
  isOffline: propIsOffline, 
  lastSyncAt: propLastSyncAt,
  showPendingActions = true,
  onRetryActions
}) => {
  const [offlineState, setOfflineState] = useState<OfflineState>(offlineService.getState());
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const unsubscribe = offlineService.subscribe(setOfflineState);
    return unsubscribe;
  }, []);

  // Use props if provided, otherwise use offline service state
  const isOffline = propIsOffline !== undefined ? propIsOffline : !offlineState.isOnline;
  const lastSyncAt = propLastSyncAt || (offlineState.lastOnlineAt ? new Date(offlineState.lastOnlineAt).toISOString() : null);
  const pendingCount = offlineState.pendingActions.filter(a => a.status === 'pending').length;
  const failedCount = offlineState.pendingActions.filter(a => a.status === 'failed').length;

  const formatSyncTime = (timestamp: string) => {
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

  const handleRetryActions = async () => {
    if (isRetrying) return;
    
    setIsRetrying(true);
    try {
      // Check network connection first
      const isOnline = await offlineService.checkNetworkConnection();
      if (isOnline) {
        await offlineService.processPendingActions();
        onRetryActions?.();
      }
    } catch (error) {
      console.error('Failed to retry actions:', error);
    } finally {
      setIsRetrying(false);
    }
  };

  const handleClearFailed = () => {
    offlineService.clearFailedActions();
  };

  // Don't show if online and no pending actions
  if (!isOffline && pendingCount === 0 && failedCount === 0 && !lastSyncAt) {
    return null;
  }

  return (
    <div className="space-y-2">
      {/* Main status indicator */}
      <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
        isOffline 
          ? 'bg-orange-50 text-orange-700 border border-orange-200' 
          : 'bg-green-50 text-green-700 border border-green-200'
      }`}>
        <div className={`w-2 h-2 rounded-full ${
          isOffline ? 'bg-orange-500' : 'bg-green-500'
        }`} />
        
        {isOffline ? (
          <span>Offline - showing cached data</span>
        ) : (
          <span>
            Last synced {lastSyncAt ? formatSyncTime(lastSyncAt) : 'never'}
          </span>
        )}
      </div>

      {/* Pending actions indicator */}
      {showPendingActions && (pendingCount > 0 || failedCount > 0) && (
        <div className="flex items-center justify-between px-3 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-sm">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
            <span>
              {pendingCount > 0 && `${pendingCount} pending`}
              {pendingCount > 0 && failedCount > 0 && ', '}
              {failedCount > 0 && `${failedCount} failed`}
              {' action'}
              {(pendingCount + failedCount) !== 1 ? 's' : ''}
            </span>
          </div>
          
          <div className="flex gap-2">
            {failedCount > 0 && (
              <button
                onClick={handleClearFailed}
                className="text-xs text-blue-600 hover:text-blue-800 underline"
              >
                Clear failed
              </button>
            )}
            {(pendingCount > 0 || failedCount > 0) && (
              <button
                onClick={handleRetryActions}
                disabled={isRetrying || isOffline}
                className="text-xs text-blue-600 hover:text-blue-800 underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isRetrying ? 'Retrying...' : 'Retry now'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cache age warning */}
      {isOffline && offlineState.cachedData.lastCacheUpdate && (
        (() => {
          const cacheAge = Date.now() - offlineState.cachedData.lastCacheUpdate;
          const cacheHours = Math.floor(cacheAge / (1000 * 60 * 60));
          
          if (cacheHours > 24) {
            return (
              <div className="flex items-center gap-2 px-3 py-2 bg-yellow-50 text-yellow-700 border border-yellow-200 rounded-lg text-sm">
                <div className="w-2 h-2 bg-yellow-500 rounded-full" />
                <span>
                  Cached data is {cacheHours > 48 ? `${Math.floor(cacheHours / 24)} days` : `${cacheHours} hours`} old
                </span>
              </div>
            );
          }
          return null;
        })()
      )}
    </div>
  );
};

export default OfflineIndicator;