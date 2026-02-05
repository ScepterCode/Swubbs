import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  AppNotification, 
  NotificationState, 
  NotificationPreferences,
  ConnectionStatus,
  NotificationType 
} from '../types/notifications';
import { notificationService } from '../services/notificationService';

interface NotificationStore extends NotificationState {
  // Actions
  addNotification: (notification: AppNotification) => void;
  removeNotification: (id: string) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotifications: () => void;
  clearOldNotifications: (olderThanHours?: number) => void;
  
  // Subscription management
  subscribeToUpdates: (userId: string) => () => void;
  unsubscribeAll: () => void;
  
  // Connection management
  updateConnectionStatus: (status: ConnectionStatus) => void;
  reconnect: () => void;
  
  // Preferences
  updatePreferences: (preferences: Partial<NotificationPreferences>) => void;
  resetPreferences: () => void;
  
  // Queue management
  processQueue: () => void;
  addToQueue: (notification: AppNotification) => void;
  clearQueue: () => void;
  
  // Utility
  getUnreadNotifications: () => AppNotification[];
  getNotificationsByType: (type: NotificationType) => AppNotification[];
  getRecentNotifications: (limit?: number) => AppNotification[];
}

const defaultPreferences: NotificationPreferences = {
  enableToasts: true,
  enableSounds: true,
  enablePush: false,
  autoCloseDelay: 5000,
  maxToastNotifications: 5,
  enabledTypes: [
    'balance_change',
    'transaction_update',
    'escrow_update',
    'referral_new',
    'commission_earned',
    'system',
    'success',
    'error',
  ],
  quietHours: {
    enabled: false,
    startTime: '22:00',
    endTime: '08:00',
  },
};

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set, get) => ({
      // Initial state
      notifications: [],
      unreadCount: 0,
      isConnected: false,
      lastConnectionTime: null,
      connectionRetryCount: 0,
      maxRetries: 5,
      retryDelay: 1000,
      queuedNotifications: [],
      preferences: defaultPreferences,

      // Actions
      addNotification: (notification: AppNotification) => {
        const state = get();
        
        // Check if notification type is enabled
        if (!state.preferences.enabledTypes.includes(notification.type)) {
          return;
        }

        // If offline, add to queue
        if (!state.isConnected) {
          get().addToQueue(notification);
          return;
        }

        // Prevent duplicate notifications
        const exists = state.notifications.some(n => n.id === notification.id);
        if (exists) return;

        const newNotifications = [notification, ...state.notifications];
        
        // Limit total notifications to prevent memory issues
        const maxNotifications = 100;
        if (newNotifications.length > maxNotifications) {
          newNotifications.splice(maxNotifications);
        }

        const newUnreadCount = newNotifications.filter(n => !n.isRead).length;

        set({
          notifications: newNotifications,
          unreadCount: newUnreadCount,
        });

        // Play sound if enabled
        if (state.preferences.enableSounds && notification.priority !== 'low') {
          get().playNotificationSound(notification.type);
        }
      },

      removeNotification: (id: string) => {
        const state = get();
        const newNotifications = state.notifications.filter(n => n.id !== id);
        const newUnreadCount = newNotifications.filter(n => !n.isRead).length;

        set({
          notifications: newNotifications,
          unreadCount: newUnreadCount,
        });
      },

      markAsRead: (id: string) => {
        const state = get();
        const newNotifications = state.notifications.map(n =>
          n.id === id ? { ...n, isRead: true } : n
        );
        const newUnreadCount = newNotifications.filter(n => !n.isRead).length;

        set({
          notifications: newNotifications,
          unreadCount: newUnreadCount,
        });
      },

      markAllAsRead: () => {
        const state = get();
        const newNotifications = state.notifications.map(n => ({ ...n, isRead: true }));

        set({
          notifications: newNotifications,
          unreadCount: 0,
        });
      },

      clearNotifications: () => {
        set({
          notifications: [],
          unreadCount: 0,
        });
      },

      clearOldNotifications: (olderThanHours: number = 24) => {
        const state = get();
        const cutoffTime = Date.now() - (olderThanHours * 60 * 60 * 1000);
        const newNotifications = state.notifications.filter(n => n.timestamp > cutoffTime);
        const newUnreadCount = newNotifications.filter(n => !n.isRead).length;

        set({
          notifications: newNotifications,
          unreadCount: newUnreadCount,
        });
      },

      subscribeToUpdates: (userId: string) => {
        // Set up notification listener
        const handleNotification = (notification: AppNotification) => {
          get().addNotification(notification);
        };

        notificationService.addEventListener('*', handleNotification);

        // Set up connection status listener
        const handleConnectionStatus = (status: ConnectionStatus) => {
          get().updateConnectionStatus(status);
          
          // Process queued notifications when reconnected
          if (status.isConnected) {
            get().processQueue();
          }
        };

        notificationService.addConnectionListener(handleConnectionStatus);

        // Subscribe to all real-time updates
        const unsubscribeRealtime = notificationService.subscribeToAllUpdates(userId);

        // Return cleanup function
        return () => {
          notificationService.removeEventListener('*', handleNotification);
          notificationService.removeConnectionListener(handleConnectionStatus);
          unsubscribeRealtime();
        };
      },

      unsubscribeAll: () => {
        notificationService.unsubscribeAll();
      },

      updateConnectionStatus: (status: ConnectionStatus) => {
        set({
          isConnected: status.isConnected,
          lastConnectionTime: status.lastConnected,
          connectionRetryCount: status.retryCount,
        });
      },

      reconnect: () => {
        notificationService.reconnect();
      },

      updatePreferences: (preferences: Partial<NotificationPreferences>) => {
        const state = get();
        set({
          preferences: { ...state.preferences, ...preferences },
        });
      },

      resetPreferences: () => {
        set({
          preferences: { ...defaultPreferences },
        });
      },

      processQueue: () => {
        const state = get();
        if (state.queuedNotifications.length === 0) return;

        // Add queued notifications
        state.queuedNotifications.forEach(notification => {
          get().addNotification(notification);
        });

        // Clear the queue
        set({ queuedNotifications: [] });
      },

      addToQueue: (notification: AppNotification) => {
        const state = get();
        const maxQueueSize = 50;
        
        let newQueue = [...state.queuedNotifications, notification];
        
        // Limit queue size
        if (newQueue.length > maxQueueSize) {
          newQueue = newQueue.slice(-maxQueueSize);
        }

        set({ queuedNotifications: newQueue });
      },

      clearQueue: () => {
        set({ queuedNotifications: [] });
      },

      getUnreadNotifications: () => {
        return get().notifications.filter(n => !n.isRead);
      },

      getNotificationsByType: (type: NotificationType) => {
        return get().notifications.filter(n => n.type === type);
      },

      getRecentNotifications: (limit: number = 10) => {
        return get().notifications
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, limit);
      },

      // Helper method for playing notification sounds
      playNotificationSound: (type: NotificationType) => {
        if (!get().preferences.enableSounds) return;

        try {
          // Create different sounds for different notification types
          const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();

          oscillator.connect(gainNode);
          gainNode.connect(audioContext.destination);

          // Different frequencies for different types
          const frequencies: Record<NotificationType, number> = {
            balance_change: 800,
            transaction_update: 600,
            escrow_update: 700,
            referral_new: 900,
            commission_earned: 1000,
            system: 500,
            error: 300,
            success: 800,
            info: 600,
            warning: 400,
          };

          oscillator.frequency.setValueAtTime(frequencies[type] || 600, audioContext.currentTime);
          oscillator.type = 'sine';

          gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

          oscillator.start(audioContext.currentTime);
          oscillator.stop(audioContext.currentTime + 0.3);
        } catch (error) {
          console.warn('Could not play notification sound:', error);
        }
      },
    }),
    {
      name: 'notification-store',
      partialize: (state) => ({
        notifications: state.notifications.slice(0, 50), // Persist recent notifications
        preferences: state.preferences,
        queuedNotifications: state.queuedNotifications,
      }),
    }
  )
);