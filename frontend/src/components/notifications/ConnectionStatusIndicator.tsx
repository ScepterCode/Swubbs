import React, { useEffect, useState } from 'react';
import { useNotificationStore } from '../../stores/notificationStore';

const ConnectionStatusIndicator: React.FC = () => {
  const { 
    isConnected, 
    lastConnectionTime, 
    connectionRetryCount,
    queuedNotifications,
    reconnect 
  } = useNotificationStore();
  
  const [showDetails, setShowDetails] = useState(false);
  const [lastConnectionText, setLastConnectionText] = useState('');

  useEffect(() => {
    if (lastConnectionTime) {
      const updateLastConnection = () => {
        const now = Date.now();
        const diff = now - lastConnectionTime;
        const minutes = Math.floor(diff / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        
        if (minutes > 0) {
          setLastConnectionText(`${minutes}m ${seconds}s ago`);
        } else {
          setLastConnectionText(`${seconds}s ago`);
        }
      };

      updateLastConnection();
      const interval = setInterval(updateLastConnection, 1000);
      
      return () => clearInterval(interval);
    }
  }, [lastConnectionTime]);

  // Don't show indicator if connected and no issues
  if (isConnected && queuedNotifications.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 z-40">
      <div
        className={`
          relative bg-white rounded-lg shadow-lg border-2 p-3 cursor-pointer transition-all duration-200
          ${isConnected 
            ? 'border-yellow-300 hover:border-yellow-400' 
            : 'border-red-300 hover:border-red-400'
          }
        `}
        onClick={() => setShowDetails(!showDetails)}
      >
        <div className="flex items-center space-x-3">
          {/* Status Icon */}
          <div className="relative">
            <div className={`
              w-3 h-3 rounded-full
              ${isConnected ? 'bg-yellow-500' : 'bg-red-500'}
            `} />
            
            {/* Pulsing animation for disconnected state */}
            {!isConnected && (
              <div className="absolute inset-0 w-3 h-3 rounded-full bg-red-500 animate-ping opacity-75" />
            )}
          </div>

          {/* Status Text */}
          <div className="text-sm">
            {isConnected ? (
              <div>
                <span className="font-medium text-yellow-700">
                  {queuedNotifications.length > 0 
                    ? `${queuedNotifications.length} queued notifications`
                    : 'Real-time connected'
                  }
                </span>
                {connectionRetryCount > 0 && (
                  <div className="text-xs text-gray-600">
                    Reconnected after {connectionRetryCount} attempts
                  </div>
                )}
              </div>
            ) : (
              <div>
                <span className="font-medium text-red-700">
                  Connection lost
                </span>
                {connectionRetryCount > 0 && (
                  <div className="text-xs text-gray-600">
                    Retrying... ({connectionRetryCount}/5)
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Expand/Collapse Icon */}
          <svg 
            className={`w-4 h-4 text-gray-500 transition-transform ${showDetails ? 'rotate-180' : ''}`}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        {/* Detailed Status Panel */}
        {showDetails && (
          <div className="absolute bottom-full left-0 mb-2 w-80 bg-white rounded-lg shadow-xl border border-gray-200 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Connection Status</h3>
                <div className={`
                  px-2 py-1 rounded-full text-xs font-medium
                  ${isConnected 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-red-100 text-red-800'
                  }
                `}>
                  {isConnected ? 'Connected' : 'Disconnected'}
                </div>
              </div>

              {/* Connection Details */}
              <div className="space-y-2 text-sm">
                {lastConnectionTime && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Last connected:</span>
                    <span className="font-medium">{lastConnectionText}</span>
                  </div>
                )}

                {connectionRetryCount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Retry attempts:</span>
                    <span className="font-medium">{connectionRetryCount}/5</span>
                  </div>
                )}

                {queuedNotifications.length > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Queued notifications:</span>
                    <span className="font-medium">{queuedNotifications.length}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex space-x-2 pt-2 border-t border-gray-200">
                {!isConnected && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      reconnect();
                    }}
                    className="flex-1 bg-blue-600 text-white text-sm font-medium py-2 px-3 rounded-md hover:bg-blue-700 transition-colors"
                  >
                    Retry Connection
                  </button>
                )}
                
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetails(false);
                  }}
                  className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-2 px-3 rounded-md hover:bg-gray-200 transition-colors"
                >
                  Close
                </button>
              </div>

              {/* Help Text */}
              <div className="text-xs text-gray-500 pt-2 border-t border-gray-200">
                {isConnected ? (
                  queuedNotifications.length > 0 ? (
                    'Queued notifications will be processed automatically.'
                  ) : (
                    'Real-time notifications are working normally.'
                  )
                ) : (
                  'Notifications will be queued until connection is restored.'
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConnectionStatusIndicator;