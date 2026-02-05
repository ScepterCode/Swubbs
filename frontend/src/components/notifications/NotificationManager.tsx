import React, { useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useNotificationStore } from '../../stores/notificationStore';
import ToastContainer from './ToastContainer';
import ConnectionStatusIndicator from './ConnectionStatusIndicator';

/**
 * NotificationManager - Central component that manages all notification functionality
 * 
 * This component should be placed at the root level of the app to:
 * - Initialize real-time subscriptions when user is authenticated
 * - Display toast notifications
 * - Show connection status indicators
 * - Handle cleanup when user logs out
 */
const NotificationManager: React.FC = () => {
  const { user } = useAuth();
  const { subscribeToUpdates, unsubscribeAll, clearNotifications } = useNotificationStore();

  useEffect(() => {
    if (!user?.id) {
      // Clean up when user logs out
      unsubscribeAll();
      clearNotifications();
      return;
    }

    // Subscribe to all real-time updates for the authenticated user
    const unsubscribe = subscribeToUpdates(user.id);

    // Cleanup function
    return () => {
      unsubscribe();
    };
  }, [user?.id, subscribeToUpdates, unsubscribeAll, clearNotifications]);

  // Only render notification components when user is authenticated
  if (!user?.id) {
    return null;
  }

  return (
    <>
      {/* Toast notifications */}
      <ToastContainer />
      
      {/* Connection status indicator */}
      <ConnectionStatusIndicator />
    </>
  );
};

export default NotificationManager;