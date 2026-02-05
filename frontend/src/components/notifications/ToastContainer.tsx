import React, { useEffect, useState } from 'react';
import { useNotificationStore } from '../../stores/notificationStore';
import { AppNotification } from '../../types/notifications';
import ToastNotification from './ToastNotification';

const ToastContainer: React.FC = () => {
  const { 
    notifications, 
    preferences, 
    removeNotification, 
    markAsRead 
  } = useNotificationStore();
  
  const [activeToasts, setActiveToasts] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!preferences.enableToasts) {
      setActiveToasts([]);
      return;
    }

    // Get recent unread notifications that should be shown as toasts
    const toastNotifications = notifications
      .filter(n => !n.isRead && n.autoClose !== false)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, preferences.maxToastNotifications);

    setActiveToasts(toastNotifications);
  }, [notifications, preferences.enableToasts, preferences.maxToastNotifications]);

  const handleCloseToast = (notificationId: string) => {
    // Mark as read instead of removing completely
    markAsRead(notificationId);
    
    // Remove from active toasts
    setActiveToasts(prev => prev.filter(n => n.id !== notificationId));
  };

  const handleToastAction = (notificationId: string, actionId: string) => {
    const notification = activeToasts.find(n => n.id === notificationId);
    if (notification) {
      const action = notification.actions?.find(a => a.id === actionId);
      if (action) {
        action.action();
      }
    }
    
    handleCloseToast(notificationId);
  };

  if (!preferences.enableToasts || activeToasts.length === 0) {
    return null;
  }

  return (
    <div 
      className="fixed top-0 right-0 z-50 p-4 space-y-2 pointer-events-none"
      style={{ maxHeight: '100vh', overflowY: 'auto' }}
    >
      {activeToasts.map((notification, index) => (
        <div
          key={notification.id}
          className="pointer-events-auto"
          style={{
            animationDelay: `${index * 100}ms`,
          }}
        >
          <ToastNotification
            notification={notification}
            onClose={() => handleCloseToast(notification.id)}
            onAction={(actionId) => handleToastAction(notification.id, actionId)}
          />
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;