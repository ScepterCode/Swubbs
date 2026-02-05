import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PWAInstallState } from '../services/pwaService';
import { pwaService } from '../services/pwaService';
import { offlineService } from '../services/offlineService';

interface PWAStore extends PWAInstallState {
  // Additional state
  showInstallPrompt: boolean;
  showUpdatePrompt: boolean;
  isOnline: boolean;
  lastOnlineAt: string | null;
  notificationPermission: NotificationPermission;
  pushSubscription: PushSubscription | null;
  
  // Offline state
  offlineState: any;
  
  // Actions
  setShowInstallPrompt: (show: boolean) => void;
  setShowUpdatePrompt: (show: boolean) => void;
  setOnlineStatus: (isOnline: boolean) => void;
  setNotificationPermission: (permission: NotificationPermission) => void;
  setPushSubscription: (subscription: PushSubscription | null) => void;
  installApp: () => Promise<boolean>;
  updateApp: () => Promise<void>;
  dismissInstallPrompt: () => void;
  dismissUpdatePrompt: () => void;
  requestNotificationPermission: () => Promise<NotificationPermission>;
  subscribeToPushNotifications: () => Promise<PushSubscription | null>;
  
  // Background sync actions
  queueOfflineAction: (tag: string, data: any) => Promise<void>;
  getOfflineActions: () => any[];
  clearOfflineActions: () => void;
  
  // Offline functionality
  subscribeToOfflineState: () => () => void;
  processPendingActions: () => Promise<void>;
  checkNetworkConnection: () => Promise<boolean>;
}

export const usePWAStore = create<PWAStore>()(
  persist(
    (set, get) => ({
      // Initial PWA state
      isInstallable: false,
      isInstalled: false,
      isStandalone: false,
      installPrompt: null,
      
      // Additional state
      showInstallPrompt: false,
      showUpdatePrompt: false,
      isOnline: navigator.onLine,
      lastOnlineAt: navigator.onLine ? new Date().toISOString() : null,
      notificationPermission: 'Notification' in window ? Notification.permission : 'denied',
      pushSubscription: null,
      offlineState: offlineService.getState(),

      // Actions
      setShowInstallPrompt: (show: boolean) => {
        set({ showInstallPrompt: show });
      },

      setShowUpdatePrompt: (show: boolean) => {
        set({ showUpdatePrompt: show });
      },

      setOnlineStatus: (isOnline: boolean) => {
        const currentState = get();
        set({ 
          isOnline,
          lastOnlineAt: isOnline ? new Date().toISOString() : currentState.lastOnlineAt
        });
      },

      setNotificationPermission: (permission: NotificationPermission) => {
        set({ notificationPermission: permission });
      },

      setPushSubscription: (subscription: PushSubscription | null) => {
        set({ pushSubscription: subscription });
      },

      installApp: async () => {
        try {
          const result = await pwaService.installApp();
          if (result?.outcome === 'accepted') {
            set({ 
              showInstallPrompt: false,
              isInstalled: true,
              isInstallable: false 
            });
            return true;
          }
          return false;
        } catch (error) {
          console.error('Failed to install app:', error);
          return false;
        }
      },

      updateApp: async () => {
        try {
          await pwaService.updateServiceWorker();
          set({ showUpdatePrompt: false });
        } catch (error) {
          console.error('Failed to update app:', error);
        }
      },

      dismissInstallPrompt: () => {
        set({ showInstallPrompt: false });
      },

      dismissUpdatePrompt: () => {
        set({ showUpdatePrompt: false });
      },

      requestNotificationPermission: async () => {
        try {
          const permission = await pwaService.requestNotificationPermission();
          set({ notificationPermission: permission });
          return permission;
        } catch (error) {
          console.error('Failed to request notification permission:', error);
          return 'denied';
        }
      },

      subscribeToPushNotifications: async () => {
        try {
          const subscription = await pwaService.subscribeToPushNotifications();
          set({ pushSubscription: subscription });
          return subscription;
        } catch (error) {
          console.error('Failed to subscribe to push notifications:', error);
          return null;
        }
      },

      queueOfflineAction: async (tag: string, data: any) => {
        try {
          // Use offline service instead of PWA service for better integration
          const actionId = offlineService.queueAction(tag as any, data);
          console.log(`Queued offline action: ${tag} with ID: ${actionId}`);
        } catch (error) {
          console.error('Failed to queue offline action:', error);
        }
      },

      getOfflineActions: () => {
        return get().offlineState?.pendingActions || [];
      },

      clearOfflineActions: () => {
        offlineService.clearCompletedActions();
      },

      subscribeToOfflineState: () => {
        return offlineService.subscribe((offlineState) => {
          set({ 
            offlineState,
            isOnline: offlineState.isOnline,
            lastOnlineAt: offlineState.lastOnlineAt ? new Date(offlineState.lastOnlineAt).toISOString() : null
          });
        });
      },

      processPendingActions: async () => {
        try {
          await offlineService.processPendingActions();
        } catch (error) {
          console.error('Failed to process pending actions:', error);
        }
      },

      checkNetworkConnection: async () => {
        try {
          return await offlineService.checkNetworkConnection();
        } catch (error) {
          console.error('Failed to check network connection:', error);
          return false;
        }
      },
    }),
    {
      name: 'pwa-store',
      partialize: (state) => ({
        lastOnlineAt: state.lastOnlineAt,
        showInstallPrompt: state.showInstallPrompt,
        notificationPermission: state.notificationPermission,
      }),
    }
  )
);

// Initialize PWA service integration
let unsubscribePWAService: (() => void) | null = null;
let unsubscribeOfflineService: (() => void) | null = null;

export const initializePWAStore = () => {
  // Subscribe to PWA service state changes
  unsubscribePWAService = pwaService.subscribe((pwaState: PWAInstallState) => {
    usePWAStore.setState({
      isInstallable: pwaState.isInstallable,
      isInstalled: pwaState.isInstalled,
      isStandalone: pwaState.isStandalone,
      installPrompt: pwaState.installPrompt,
    });
  });

  // Subscribe to offline service state changes
  unsubscribeOfflineService = offlineService.subscribe((offlineState) => {
    usePWAStore.setState({
      offlineState,
      isOnline: offlineState.isOnline,
      lastOnlineAt: offlineState.lastOnlineAt ? new Date(offlineState.lastOnlineAt).toISOString() : null,
    });
  });

  // Set up online/offline listeners (redundant with offline service, but kept for compatibility)
  const handleOnline = () => {
    usePWAStore.getState().setOnlineStatus(true);
  };

  const handleOffline = () => {
    usePWAStore.getState().setOnlineStatus(false);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Listen for PWA update events
  const handleUpdateAvailable = () => {
    usePWAStore.getState().setShowUpdatePrompt(true);
  };

  window.addEventListener('pwa-update-available', handleUpdateAvailable);

  // Return cleanup function
  return () => {
    if (unsubscribePWAService) {
      unsubscribePWAService();
    }
    if (unsubscribeOfflineService) {
      unsubscribeOfflineService();
    }
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('pwa-update-available', handleUpdateAvailable);
  };
};