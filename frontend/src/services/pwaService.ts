import { Workbox } from 'workbox-window';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isStandalone: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
}

class PWAService {
  private installPrompt: BeforeInstallPromptEvent | null = null;
  private workbox: Workbox | null = null;
  private listeners: Set<(state: PWAInstallState) => void> = new Set();

  constructor() {
    this.initializeServiceWorker();
    this.setupInstallPromptListener();
    this.setupAppInstalledListener();
  }

  private initializeServiceWorker() {
    if ('serviceWorker' in navigator) {
      this.workbox = new Workbox('/sw.js');
      
      // Listen for service worker updates
      this.workbox.addEventListener('waiting', (event) => {
        console.log('New service worker is waiting to activate');
        // Show update available notification
        this.notifyUpdateAvailable();
      });

      this.workbox.addEventListener('controlling', (event) => {
        console.log('New service worker is now controlling the page');
        // Reload the page to get the latest content
        window.location.reload();
      });

      this.workbox.addEventListener('installed', (event) => {
        console.log('Service worker installed');
        if (event.isUpdate) {
          console.log('Service worker updated');
        }
      });

      // Register the service worker
      this.workbox.register().then((registration) => {
        console.log('Service worker registered successfully');
        
        // Set up periodic background sync if supported
        if ('periodicSync' in registration) {
          this.setupPeriodicSync(registration);
        }
      }).catch((error) => {
        console.error('Service worker registration failed:', error);
      });
    }
  }

  private setupInstallPromptListener() {
    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.installPrompt = e as BeforeInstallPromptEvent;
      this.notifyStateChange();
    });
  }

  private setupAppInstalledListener() {
    window.addEventListener('appinstalled', () => {
      console.log('PWA was installed');
      this.installPrompt = null;
      this.notifyStateChange();
    });
  }

  private notifyStateChange() {
    const state = this.getInstallState();
    this.listeners.forEach(listener => listener(state));
  }

  private notifyUpdateAvailable() {
    // Dispatch custom event for update notification
    window.dispatchEvent(new CustomEvent('pwa-update-available'));
  }

  public getInstallState(): PWAInstallState {
    return {
      isInstallable: !!this.installPrompt,
      isInstalled: this.isAppInstalled(),
      isStandalone: this.isStandaloneMode(),
      installPrompt: this.installPrompt
    };
  }

  public isAppInstalled(): boolean {
    // Check if app is installed (various methods)
    return (
      this.isStandaloneMode() ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://')
    );
  }

  public isStandaloneMode(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches;
  }

  public async installApp(): Promise<{ outcome: 'accepted' | 'dismissed'; platform: string } | null> {
    if (!this.installPrompt) {
      return null;
    }

    try {
      await this.installPrompt.prompt();
      const choiceResult = await this.installPrompt.userChoice;
      
      if (choiceResult.outcome === 'accepted') {
        console.log('User accepted the install prompt');
      } else {
        console.log('User dismissed the install prompt');
      }

      this.installPrompt = null;
      this.notifyStateChange();
      
      return choiceResult;
    } catch (error) {
      console.error('Error during app installation:', error);
      return null;
    }
  }

  public subscribe(listener: (state: PWAInstallState) => void): () => void {
    this.listeners.add(listener);
    
    // Immediately notify with current state
    listener(this.getInstallState());
    
    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async updateServiceWorker(): Promise<void> {
    if (this.workbox) {
      try {
        await this.workbox.messageSkipWaiting();
      } catch (error) {
        console.error('Error updating service worker:', error);
      }
    }
  }

  public async checkForUpdates(): Promise<void> {
    if (this.workbox) {
      try {
        await this.workbox.update();
      } catch (error) {
        console.error('Error checking for updates:', error);
      }
    }
  }

  // Background sync for offline actions
  public async queueBackgroundSync(tag: string, data: any): Promise<void> {
    if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
      try {
        const registration = await navigator.serviceWorker.ready;
        
        // Store data in IndexedDB for the service worker to access
        await this.storeOfflineAction(tag, data);
        
        // Register background sync with specific tags
        const syncTag = `${tag}-sync`;
        const sync = (registration as any).sync;
        if (sync) {
          await sync.register(syncTag);
          console.log(`Background sync registered for tag: ${syncTag}`);
        }
      } catch (error) {
        console.error('Background sync registration failed:', error);
        // Fallback: store in localStorage for manual retry
        this.storeOfflineActionFallback(tag, data);
      }
    } else {
      // Fallback for browsers without background sync
      this.storeOfflineActionFallback(tag, data);
    }
  }

  private async setupPeriodicSync(registration: ServiceWorkerRegistration): Promise<void> {
    try {
      // Register periodic background sync for balance updates
      const periodicSync = (registration as any).periodicSync;
      if (periodicSync) {
        await periodicSync.register('balance-sync', {
          minInterval: 24 * 60 * 60 * 1000, // 24 hours
        });
        console.log('Periodic sync registered');
      }
    } catch (error) {
      console.log('Periodic sync not supported or failed:', error);
    }
  }

  public async requestNotificationPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      console.log('This browser does not support notifications');
      return 'denied';
    }

    if (Notification.permission === 'granted') {
      return 'granted';
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission;
    }

    return Notification.permission;
  }

  public async subscribeToPushNotifications(): Promise<PushSubscription | null> {
    try {
      const registration = await navigator.serviceWorker.ready;
      
      // Check if already subscribed
      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        return existingSubscription;
      }

      // Subscribe to push notifications
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(
          // Replace with your VAPID public key
          'BEl62iUYgUivxIkv69yViEuiBIa40HI80NM9f8HnRG-ATXBYjk_rq8A1-PsGFcP2rMLHqbRD8BjhQAjSVPGGDkw'
        )
      });

      console.log('Push notification subscription successful');
      return subscription;
    } catch (error) {
      console.error('Push notification subscription failed:', error);
      return null;
    }
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  private async storeOfflineAction(tag: string, data: any): Promise<void> {
    // Simple IndexedDB storage for offline actions
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('SwubsOfflineActions', 1);
      
      request.onerror = () => reject(request.error);
      
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(['actions'], 'readwrite');
        const store = transaction.objectStore('actions');
        
        store.add({
          tag,
          data,
          timestamp: Date.now()
        });
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      };
      
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('actions')) {
          const store = db.createObjectStore('actions', { keyPath: 'id', autoIncrement: true });
          store.createIndex('tag', 'tag', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });
  }

  private storeOfflineActionFallback(tag: string, data: any): void {
    const offlineActions = JSON.parse(localStorage.getItem('swubs-offline-actions') || '[]');
    offlineActions.push({
      tag,
      data,
      timestamp: Date.now()
    });
    localStorage.setItem('swubs-offline-actions', JSON.stringify(offlineActions));
  }

  public getOfflineActions(): any[] {
    return JSON.parse(localStorage.getItem('swubs-offline-actions') || '[]');
  }

  public clearOfflineActions(): void {
    localStorage.removeItem('swubs-offline-actions');
  }

  // Methods for integration tests
  public async cacheEssentialResources(): Promise<void> {
    if ('caches' in window) {
      try {
        const cache = await caches.open('swubs-essential-v1');
        const essentialResources = [
          '/',
          '/static/js/main.js',
          '/static/css/main.css',
          '/manifest.json'
        ];
        await cache.addAll(essentialResources);
        console.log('Essential resources cached');
      } catch (error) {
        console.error('Failed to cache essential resources:', error);
      }
    }
  }

  public async getCachedResponse(url: string): Promise<Response | undefined> {
    if ('caches' in window) {
      try {
        const cache = await caches.open('swubs-essential-v1');
        return await cache.match(url);
      } catch (error) {
        console.error('Failed to get cached response:', error);
        return undefined;
      }
    }
    return undefined;
  }

  public async updateCache(url: string, response: Response): Promise<void> {
    if ('caches' in window) {
      try {
        const cache = await caches.open('swubs-essential-v1');
        await cache.put(url, response);
        console.log(`Cache updated for: ${url}`);
      } catch (error) {
        console.error('Failed to update cache:', error);
      }
    }
  }

  public async handleBackgroundSync(event: any): Promise<void> {
    if (event.tag === 'background-sync') {
      const { offlineService } = await import('./offlineService');
      await offlineService.processQueuedActions();
    }
  }

  public async registerServiceWorker(): Promise<void> {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('Service worker registered successfully');
      } catch (error) {
        console.error('Service worker registration failed:', error);
        throw error;
      }
    }
  }
}

// Export singleton instance
export const pwaService = new PWAService();