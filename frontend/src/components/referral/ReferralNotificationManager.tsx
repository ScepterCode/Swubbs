import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useReferralStore } from '../../stores/referralStore';
import CommissionNotification from './CommissionNotification';
import { Commission } from '../../types';

interface NotificationItem {
  id: string;
  commission: Commission;
  timestamp: number;
}

const ReferralNotificationManager: React.FC = () => {
  const { user } = useAuth();
  const { subscribeToUpdates } = useReferralStore();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user?.id) return;

    // Subscribe to real-time commission updates
    const unsubscribe = subscribeToUpdates(user.id);

    return unsubscribe;
  }, [user?.id, subscribeToUpdates]);

  // Listen for new commissions and create notifications
  useEffect(() => {
    if (!user?.id) return;

    const handleNewCommission = (commission: Commission) => {
      const notification: NotificationItem = {
        id: `${commission.id}-${Date.now()}`,
        commission,
        timestamp: Date.now(),
      };

      setNotifications(prev => [...prev, notification]);

      // Auto-remove old notifications after 10 seconds
      setTimeout(() => {
        setNotifications(prev => prev.filter(n => n.id !== notification.id));
      }, 10000);
    };

    // This would be called by the store when new commissions arrive
    // For now, we'll rely on the store's subscription handling
    
    return () => {
      // Cleanup if needed
    };
  }, [user?.id]);

  const handleCloseNotification = (notificationId: string) => {
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
  };

  return (
    <div className="fixed top-0 right-0 z-50 p-4 space-y-2 pointer-events-none">
      {notifications.map((notification) => (
        <div key={notification.id} className="pointer-events-auto">
          <CommissionNotification
            commission={notification.commission}
            onClose={() => handleCloseNotification(notification.id)}
            autoClose={true}
            duration={5000}
          />
        </div>
      ))}
    </div>
  );
};

export default ReferralNotificationManager;