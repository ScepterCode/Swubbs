/**
 * Integration tests for PWA offline functionality and sync.
 * 
 * Tests complete offline scenarios including:
 * - Offline detection and UI indicators
 * - Action queuing during offline periods
 * - Data synchronization when online
 * - Service worker caching
 * - Background sync functionality
 * 
 * **Validates: Requirements 2.5, 9.3, 9.4, 9.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import WalletDashboard from '../../components/wallet/WalletDashboard';
import TransferForm from '../../components/wallet/TransferForm';
import { offlineService } from '../../services/offlineService';
import { pwaService } from '../../services/pwaService';

// Mock service worker
const mockServiceWorker = {
  postMessage: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn()
};

// Mock navigator
Object.defineProperty(window, 'navigator', {
  value: {
    ...window.navigator,
    serviceWorker: {
      ready: Promise.resolve({
        active: mockServiceWorker,
        sync: {
          register: vi.fn()
        }
      }),
      register: vi.fn(),
      addEventListener: vi.fn()
    },
    onLine: true
  },
  writable: true
});

// Mock Supabase
vi.mock('../../services/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'test-token' } }
      })
    }
  }
}));

describe('PWA Offline Integration', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });
    
    // Reset online status
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      writable: true
    });
    
    vi.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderWithProviders = (component: React.ReactElement) => {
    return render(
      <QueryClientProvider client={queryClient}>
        {component}
      </QueryClientProvider>
    );
  };

  describe('Offline Detection', () => {
    it('should detect when user goes offline', async () => {
      // Arrange
      renderWithProviders(<WalletDashboard />);
      
      // Act - Simulate going offline
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      // Trigger offline event
      const offlineEvent = new Event('offline');
      window.dispatchEvent(offlineEvent);
      
      // Assert
      await waitFor(() => {
        expect(screen.getByText(/offline/i)).toBeInTheDocument();
      });
    });

    it('should detect when user comes back online', async () => {
      // Arrange - Start offline
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      renderWithProviders(<WalletDashboard />);
      
      // Act - Go back online
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        writable: true
      });
      
      const onlineEvent = new Event('online');
      window.dispatchEvent(onlineEvent);
      
      // Assert
      await waitFor(() => {
        expect(screen.queryByText(/offline/i)).not.toBeInTheDocument();
      });
    });

    it('should show cached balance when offline', async () => {
      // Arrange
      const cachedBalance = 150.75;
      queryClient.setQueryData(['balance', 'user-123'], cachedBalance);
      
      // Go offline
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      renderWithProviders(<WalletDashboard />);
      
      // Assert
      await waitFor(() => {
        expect(screen.getByText(/150\.75/)).toBeInTheDocument();
        expect(screen.getByText(/cached/i)).toBeInTheDocument();
      });
    });
  });

  describe('Action Queuing', () => {
    it('should queue transfer actions when offline', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      const queueSpy = vi.spyOn(offlineService, 'queueAction');
      
      renderWithProviders(<TransferForm />);
      
      // Act
      fireEvent.change(screen.getByLabelText(/phone/i), {
        target: { value: '+2348012345678' }
      });
      fireEvent.change(screen.getByLabelText(/amount/i), {
        target: { value: '50' }
      });
      fireEvent.click(screen.getByRole('button', { name: /send/i }));
      
      // Assert
      await waitFor(() => {
        expect(queueSpy).toHaveBeenCalledWith({
          type: 'transfer',
          data: {
            to_phone: '+2348012345678',
            amount: 50,
            description: undefined
          },
          timestamp: expect.any(Number)
        });
      });
    });

    it('should show queued actions indicator', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      // Mock queued actions
      vi.spyOn(offlineService, 'getQueuedActions').mockReturnValue([
        {
          id: '1',
          type: 'transfer',
          data: { to_phone: '+2348012345678', amount: 50 },
          timestamp: Date.now()
        }
      ]);
      
      renderWithProviders(<WalletDashboard />);
      
      // Assert
      await waitFor(() => {
        expect(screen.getByText(/1 pending action/i)).toBeInTheDocument();
      });
    });

    it('should prevent duplicate actions in queue', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      const queueSpy = vi.spyOn(offlineService, 'queueAction');
      
      renderWithProviders(<TransferForm />);
      
      // Act - Submit same transfer twice
      const phoneInput = screen.getByLabelText(/phone/i);
      const amountInput = screen.getByLabelText(/amount/i);
      const submitButton = screen.getByRole('button', { name: /send/i });
      
      fireEvent.change(phoneInput, { target: { value: '+2348012345678' } });
      fireEvent.change(amountInput, { target: { value: '50' } });
      fireEvent.click(submitButton);
      fireEvent.click(submitButton);
      
      // Assert - Should only queue once
      await waitFor(() => {
        expect(queueSpy).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('Background Sync', () => {
    it('should register background sync when actions are queued', async () => {
      // Arrange
      const registerSyncSpy = vi.fn();
      (navigator.serviceWorker.ready as Promise<any>).then = vi.fn().mockImplementation((callback) => {
        callback({
          sync: { register: registerSyncSpy }
        });
      });
      
      // Act
      await offlineService.queueAction({
        type: 'transfer',
        data: { to_phone: '+2348012345678', amount: 50 },
        timestamp: Date.now()
      });
      
      // Assert
      expect(registerSyncSpy).toHaveBeenCalledWith('background-sync');
    });

    it('should process queued actions when sync event fires', async () => {
      // Arrange
      const processSpy = vi.spyOn(offlineService, 'processQueuedActions');
      
      // Mock queued actions
      vi.spyOn(offlineService, 'getQueuedActions').mockReturnValue([
        {
          id: '1',
          type: 'transfer',
          data: { to_phone: '+2348012345678', amount: 50 },
          timestamp: Date.now()
        }
      ]);
      
      // Act - Simulate sync event
      const syncEvent = new Event('sync');
      (syncEvent as any).tag = 'background-sync';
      
      // Simulate service worker sync event
      await pwaService.handleBackgroundSync(syncEvent as any);
      
      // Assert
      expect(processSpy).toHaveBeenCalled();
    });

    it('should retry failed sync operations', async () => {
      // Arrange
      const mockFailedAction = {
        id: '1',
        type: 'transfer',
        data: { to_phone: '+2348012345678', amount: 50 },
        timestamp: Date.now(),
        retryCount: 1
      };
      
      vi.spyOn(offlineService, 'getQueuedActions').mockReturnValue([mockFailedAction]);
      
      // Mock API failure then success
      const { supabase } = await import('../../services/supabase');
      (supabase.rpc as any)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({ data: { id: 'txn-123' }, error: null });
      
      // Act
      await offlineService.processQueuedActions();
      
      // Assert - Should retry the action
      expect(supabase.rpc).toHaveBeenCalledTimes(2);
    });
  });

  describe('Data Synchronization', () => {
    it('should sync cached data when coming back online', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      renderWithProviders(<WalletDashboard />);
      
      // Mock cached data
      queryClient.setQueryData(['balance', 'user-123'], 100.00);
      
      // Act - Go back online
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        writable: true
      });
      
      const onlineEvent = new Event('online');
      window.dispatchEvent(onlineEvent);
      
      // Assert - Should invalidate and refetch data
      await waitFor(() => {
        expect(queryClient.getQueryState(['balance', 'user-123'])?.isInvalidated).toBe(true);
      });
    });

    it('should merge offline changes with server state', async () => {
      // Arrange
      const initialBalance = 100.00;
      const offlineTransfer = 25.00;
      const expectedBalance = initialBalance - offlineTransfer;
      
      // Start with cached balance
      queryClient.setQueryData(['balance', 'user-123'], initialBalance);
      
      // Queue offline transfer
      await offlineService.queueAction({
        type: 'transfer',
        data: { to_phone: '+2348012345678', amount: offlineTransfer },
        timestamp: Date.now()
      });
      
      // Mock server response when processing queue
      const { supabase } = await import('../../services/supabase');
      (supabase.rpc as any).mockResolvedValue({
        data: { id: 'txn-123', new_balance: expectedBalance },
        error: null
      });
      
      // Act - Process queued actions
      await offlineService.processQueuedActions();
      
      // Assert - Balance should be updated
      expect(queryClient.getQueryData(['balance', 'user-123'])).toBe(expectedBalance);
    });

    it('should handle sync conflicts gracefully', async () => {
      // Arrange
      const conflictingSpy = vi.spyOn(offlineService, 'handleSyncConflict');
      
      // Mock server returning different state than expected
      const { supabase } = await import('../../services/supabase');
      (supabase.rpc as any).mockResolvedValue({
        data: null,
        error: { message: 'Insufficient balance', code: 'CONFLICT' }
      });
      
      // Queue action
      await offlineService.queueAction({
        type: 'transfer',
        data: { to_phone: '+2348012345678', amount: 1000 },
        timestamp: Date.now()
      });
      
      // Act
      await offlineService.processQueuedActions();
      
      // Assert
      expect(conflictingSpy).toHaveBeenCalled();
    });
  });

  describe('Service Worker Caching', () => {
    it('should cache essential app resources', async () => {
      // Arrange
      const cacheSpy = vi.fn();
      const mockCache = {
        addAll: cacheSpy,
        match: vi.fn(),
        put: vi.fn()
      };
      
      (global as any).caches = {
        open: vi.fn().mockResolvedValue(mockCache)
      };
      
      // Act
      await pwaService.cacheEssentialResources();
      
      // Assert
      expect(cacheSpy).toHaveBeenCalledWith([
        '/',
        '/static/js/main.js',
        '/static/css/main.css',
        '/manifest.json'
      ]);
    });

    it('should serve cached content when offline', async () => {
      // Arrange
      const mockResponse = new Response('cached content');
      const mockCache = {
        match: vi.fn().mockResolvedValue(mockResponse),
        addAll: vi.fn(),
        put: vi.fn()
      };
      
      (global as any).caches = {
        open: vi.fn().mockResolvedValue(mockCache)
      };
      
      // Act
      const response = await pwaService.getCachedResponse('/');
      
      // Assert
      expect(response).toBe(mockResponse);
      expect(mockCache.match).toHaveBeenCalledWith('/');
    });

    it('should update cache when new content is available', async () => {
      // Arrange
      const putSpy = vi.fn();
      const mockCache = {
        match: vi.fn(),
        addAll: vi.fn(),
        put: putSpy
      };
      
      (global as any).caches = {
        open: vi.fn().mockResolvedValue(mockCache)
      };
      
      const newResponse = new Response('new content');
      
      // Act
      await pwaService.updateCache('/', newResponse);
      
      // Assert
      expect(putSpy).toHaveBeenCalledWith('/', newResponse);
    });
  });

  describe('Offline UI Indicators', () => {
    it('should show offline banner when disconnected', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      renderWithProviders(<WalletDashboard />);
      
      // Act
      const offlineEvent = new Event('offline');
      window.dispatchEvent(offlineEvent);
      
      // Assert
      await waitFor(() => {
        expect(screen.getByRole('banner')).toHaveTextContent(/offline/i);
      });
    });

    it('should disable form submissions when offline', async () => {
      // Arrange
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      
      renderWithProviders(<TransferForm />);
      
      // Assert
      const submitButton = screen.getByRole('button', { name: /send/i });
      expect(submitButton).toBeDisabled();
    });

    it('should show sync progress indicator', async () => {
      // Arrange
      vi.spyOn(offlineService, 'getQueuedActions').mockReturnValue([
        { id: '1', type: 'transfer', data: {}, timestamp: Date.now() }
      ]);
      
      vi.spyOn(offlineService, 'isSyncing').mockReturnValue(true);
      
      renderWithProviders(<WalletDashboard />);
      
      // Assert
      await waitFor(() => {
        expect(screen.getByText(/syncing/i)).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle storage quota exceeded', async () => {
      // Arrange
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Mock storage quota exceeded
      vi.spyOn(offlineService, 'queueAction').mockRejectedValue(
        new Error('QuotaExceededError')
      );
      
      // Act
      try {
        await offlineService.queueAction({
          type: 'transfer',
          data: { to_phone: '+2348012345678', amount: 50 },
          timestamp: Date.now()
        });
      } catch (error) {
        // Expected to fail
      }
      
      // Assert
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Storage quota exceeded')
      );
      
      consoleSpy.mockRestore();
    });

    it('should handle service worker registration failure', async () => {
      // Arrange
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Mock service worker registration failure
      (navigator.serviceWorker.register as any).mockRejectedValue(
        new Error('Service worker registration failed')
      );
      
      // Act
      await pwaService.registerServiceWorker();
      
      // Assert
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Service worker registration failed')
      );
      
      consoleSpy.mockRestore();
    });
  });
});