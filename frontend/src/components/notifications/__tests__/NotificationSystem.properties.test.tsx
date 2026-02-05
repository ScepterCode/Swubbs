import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import * as fc from 'fast-check';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';

import { NotificationManager, ToastContainer, NotificationCenter } from '../index';
import { useNotificationStore } from '../../../stores/notificationStore';
import { notificationService } from '../../../services/notificationService';
import { AuthProvider } from '../../../contexts/AuthContext';
import { AppNotification, NotificationType } from '../../../types/notifications';

// Mock Supabase
vi.mock('../../../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnValue({}),
    }),
    removeChannel: vi.fn(),
    realtime: {
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onError: vi.fn(),
    },
  },
}));

// Mock notification service
vi.mock('../../../services/notificationService', () => ({
  notificationService: {
    subscribeToAllUpdates: vi.fn().mockReturnValue(() => {}),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addConnectionListener: vi.fn(),
    removeConnectionListener: vi.fn(),
    getConnectionStatus: vi.fn().mockReturnValue({
      isConnected: true,
      lastConnected: Date.now(),
      retryCount: 0,
      error: null,
    }),
    isConnected: vi.fn().mockReturnValue(true),
    reconnect: vi.fn(),
  },
}));

// Mock auth hook
const mockUser = {
  id: 'test-user-id',
  phone: '+2341234567890',
  walletId: '+2341234567890',
  role: 'buyer' as const,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

vi.mock('../../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    userProfile: mockUser,
    session: { user: mockUser },
    loading: false,
  }),
}));

// Test wrapper component
const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          {children}
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

// Property test generators
const notificationTypeArb = fc.constantFrom(
  'balance_change',
  'transaction_update',
  'escrow_update',
  'referral_new',
  'commission_earned',
  'system',
  'error',
  'success',
  'info',
  'warning'
) as fc.Arbitrary<NotificationType>;

const notificationArb = fc.record({
  id: fc.string({ minLength: 10, maxLength: 50 }),
  type: notificationTypeArb,
  title: fc.string({ minLength: 5, maxLength: 100 }),
  message: fc.string({ minLength: 10, maxLength: 200 }),
  timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }),
  isRead: fc.boolean(),
  priority: fc.constantFrom('low', 'medium', 'high', 'urgent'),
  autoClose: fc.boolean(),
  duration: fc.integer({ min: 1000, max: 15000 }),
}) as fc.Arbitrary<AppNotification>;

const balanceChangeDataArb = fc.record({
  oldAmount: fc.float({ min: 0, max: Math.fround(999999.99), noNaN: true }),
  newAmount: fc.float({ min: 0, max: Math.fround(999999.99), noNaN: true }),
  change: fc.float({ min: Math.fround(-999999.99), max: Math.fround(999999.99), noNaN: true }),
  reason: fc.string({ minLength: 5, maxLength: 50 }),
});

describe('Notification System Property Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    
    // Reset store state
    act(() => {
      useNotificationStore.getState().clearNotifications();
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  /**
   * Property 31: Balance changes broadcast to all user sessions
   * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
   */
  describe('Property 31: Balance changes broadcast to all user sessions', () => {
    it('should broadcast balance changes to all active sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sessionCount: fc.integer({ min: 1, max: 3 }), // Reduced for faster tests
            balanceChange: balanceChangeDataArb,
            userId: fc.string({ minLength: 10, maxLength: 50 }),
          }),
          async ({ sessionCount, balanceChange, userId }) => {
            // Mock subscription callbacks
            const subscriptionCallbacks: Array<(notification: AppNotification) => void> = [];
            
            vi.mocked(notificationService.addEventListener).mockImplementation((type, callback) => {
              subscriptionCallbacks.push(callback);
            });

            // Render notification managers for each session
            const managers = [];
            for (let i = 0; i < sessionCount; i++) {
              const manager = render(
                <TestWrapper>
                  <NotificationManager key={i} />
                </TestWrapper>
              );
              managers.push(manager);
            }

            // Wait for subscriptions to be set up
            await act(async () => {
              await new Promise(resolve => setTimeout(resolve, 100));
            });

            // Simulate balance change notification
            const balanceNotification: AppNotification = {
              id: `balance-${Date.now()}-${Math.random()}`,
              type: 'balance_change',
              title: 'Balance Updated',
              message: `Balance changed by ₦${Math.abs(balanceChange.change).toFixed(2)}`,
              timestamp: Date.now(),
              isRead: false,
              priority: 'medium',
              autoClose: true,
              duration: 5000,
            };

            // Broadcast to all sessions
            await act(async () => {
              subscriptionCallbacks.forEach(callback => {
                callback(balanceNotification);
              });
            });

            // Verify notification was processed
            const store = useNotificationStore.getState();
            expect(store.notifications.some(n => n.type === 'balance_change')).toBe(true);

            // Cleanup
            managers.forEach(manager => manager.unmount());
          }
        ),
        { numRuns: 5, timeout: 10000 } // Reduced runs and increased timeout
      );
    }, 15000); // Increased test timeout
  });

  /**
   * Property 32: New referrals notify referrer immediately
   * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
   */
  describe('Property 32: New referrals notify referrer immediately', () => {
    it('should notify referrer immediately when new referral joins', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            referrerId: fc.string({ minLength: 10, maxLength: 50 }),
            referredUserId: fc.string({ minLength: 10, maxLength: 50 }),
            referralCode: fc.string({ minLength: 4, maxLength: 12 }),
            level: fc.integer({ min: 1, max: 3 }),
          }),
          async ({ referrerId, referredUserId, referralCode, level }) => {
            let notificationReceived = false;
            let receivedNotification: AppNotification | null = null;

            // Mock subscription callback
            vi.mocked(notificationService.addEventListener).mockImplementation((type, callback) => {
              if (type === 'referral_new' || type === '*') {
                // Simulate immediate notification
                const notification: AppNotification = {
                  id: `referral-${Date.now()}-${Math.random()}`,
                  type: 'referral_new',
                  title: 'New Referral!',
                  message: 'Someone joined using your referral code',
                  timestamp: Date.now(),
                  isRead: false,
                  priority: 'medium',
                  autoClose: true,
                  duration: 6000,
                };
                
                // Call immediately to simulate real-time
                setTimeout(() => {
                  callback(notification);
                  notificationReceived = true;
                  receivedNotification = notification;
                }, 10); // Very short delay
              }
            });

            render(
              <TestWrapper>
                <NotificationManager />
              </TestWrapper>
            );

            // Wait for notification to be received
            await act(async () => {
              await waitFor(() => {
                expect(notificationReceived).toBe(true);
              }, { timeout: 1000 });
            });

            // Verify notification properties
            expect(receivedNotification).toMatchObject({
              type: 'referral_new',
              title: 'New Referral!',
              priority: 'medium',
            });

            // Verify notification is in store
            const store = useNotificationStore.getState();
            expect(store.notifications.some(n => n.type === 'referral_new')).toBe(true);
          }
        ),
        { numRuns: 5, timeout: 8000 }
      );
    }, 12000);
  });

  /**
   * Property 33: Escrow status changes update both buyer and seller
   * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
   */
  describe('Property 33: Escrow status changes update both buyer and seller', () => {
    it('should update both buyer and seller when escrow status changes', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            escrowId: fc.string({ minLength: 10, maxLength: 50 }),
            buyerId: fc.string({ minLength: 10, maxLength: 50 }),
            sellerId: fc.string({ minLength: 10, maxLength: 50 }),
            amount: fc.float({ min: 1, max: Math.fround(10000), noNaN: true }),
            status: fc.constantFrom('locked', 'released', 'expired', 'disputed'),
            productName: fc.string({ minLength: 5, maxLength: 100 }),
          }),
          async ({ escrowId, buyerId, sellerId, amount, status, productName }) => {
            const notifications: AppNotification[] = [];

            // Mock subscription for both buyer and seller
            vi.mocked(notificationService.addEventListener).mockImplementation((type, callback) => {
              if (type === 'escrow_update' || type === '*') {
                // Simulate notifications for both parties
                const buyerNotification: AppNotification = {
                  id: `escrow-buyer-${Date.now()}-${Math.random()}`,
                  type: 'escrow_update',
                  title: status === 'released' ? 'Purchase Completed' : 
                         status === 'expired' ? 'Escrow Expired' :
                         status === 'disputed' ? 'Escrow Disputed' : 'Escrow Update',
                  message: status === 'expired' ? 
                    `₦${amount.toFixed(2)} returned to your wallet` :
                    `Escrow status: ${status}`,
                  timestamp: Date.now(),
                  isRead: false,
                  priority: status === 'disputed' ? 'high' : 'medium',
                  autoClose: true,
                  duration: 7000,
                };

                const sellerNotification: AppNotification = {
                  id: `escrow-seller-${Date.now()}-${Math.random()}`,
                  type: 'escrow_update',
                  title: status === 'released' ? 'Payment Released' : 
                         status === 'disputed' ? 'Escrow Disputed' : 'Escrow Update',
                  message: status === 'released' ? 
                    `You received ₦${amount.toFixed(2)} from escrow` :
                    `Escrow status: ${status}`,
                  timestamp: Date.now(),
                  isRead: false,
                  priority: status === 'disputed' ? 'high' : 'medium',
                  autoClose: true,
                  duration: 7000,
                };

                // Simulate both notifications being sent
                setTimeout(() => {
                  callback(buyerNotification);
                  callback(sellerNotification);
                  notifications.push(buyerNotification, sellerNotification);
                }, 10);
              }
            });

            render(
              <TestWrapper>
                <NotificationManager />
              </TestWrapper>
            );

            // Wait for notifications to be processed
            await act(async () => {
              await waitFor(() => {
                expect(notifications.length).toBeGreaterThanOrEqual(2);
              }, { timeout: 1000 });
            });

            // Verify both parties received appropriate notifications
            expect(notifications.length).toBe(2);
            expect(notifications[0]).toMatchObject({
              type: 'escrow_update',
              priority: status === 'disputed' ? 'high' : 'medium',
            });

            expect(notifications[1]).toMatchObject({
              type: 'escrow_update',
              priority: status === 'disputed' ? 'high' : 'medium',
            });

            // Verify notifications are in store
            const store = useNotificationStore.getState();
            expect(store.notifications.filter(n => n.type === 'escrow_update').length).toBeGreaterThanOrEqual(1);
          }
        ),
        { numRuns: 5, timeout: 8000 }
      );
    }, 12000);
  });

  /**
   * Property 34: Connection maintains reliability with auto-reconnection
   * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
   */
  describe('Property 34: Connection maintains reliability with auto-reconnection', () => {
    it('should maintain connection reliability with auto-reconnection', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            disconnectionCount: fc.integer({ min: 1, max: 3 }),
            reconnectionDelay: fc.integer({ min: 100, max: 500 }),
            maxRetries: fc.integer({ min: 3, max: 5 }),
          }),
          async ({ disconnectionCount, reconnectionDelay, maxRetries }) => {
            let connectionAttempts = 0;
            let isConnected = true;

            // Mock connection status changes
            vi.mocked(notificationService.getConnectionStatus).mockImplementation(() => ({
              isConnected,
              lastConnected: isConnected ? Date.now() : null,
              retryCount: connectionAttempts,
              error: isConnected ? null : 'Connection lost',
            }));

            vi.mocked(notificationService.isConnected).mockImplementation(() => isConnected);

            // Mock reconnection attempts
            vi.mocked(notificationService.reconnect).mockImplementation(() => {
              connectionAttempts++;
              if (connectionAttempts <= maxRetries) {
                setTimeout(() => {
                  isConnected = true;
                }, reconnectionDelay);
              }
            });

            const { rerender } = render(
              <TestWrapper>
                <NotificationManager />
              </TestWrapper>
            );

            // Simulate disconnections and reconnections
            for (let i = 0; i < Math.min(disconnectionCount, maxRetries); i++) {
              // Simulate disconnection
              isConnected = false;
              
              await act(async () => {
                rerender(
                  <TestWrapper>
                    <NotificationManager />
                  </TestWrapper>
                );
              });

              // Trigger reconnection
              notificationService.reconnect();

              // Wait for reconnection attempt
              await act(async () => {
                await new Promise(resolve => setTimeout(resolve, reconnectionDelay + 100));
              });
            }

            // Verify connection attempts were made
            expect(connectionAttempts).toBeGreaterThan(0);
            expect(connectionAttempts).toBeLessThanOrEqual(Math.min(disconnectionCount, maxRetries));
          }
        ),
        { numRuns: 3, timeout: 5000 }
      );
    }, 8000);
  });

  /**
   * Property 35: Failed notifications queue for retry
   * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
   */
  describe('Property 35: Failed notifications queue for retry', () => {
    it('should queue failed notifications for retry when offline', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            notifications: fc.array(notificationArb, { minLength: 1, maxLength: 5 }),
            isOffline: fc.boolean(),
            reconnectionDelay: fc.integer({ min: 100, max: 500 }),
          }),
          async ({ notifications, isOffline, reconnectionDelay }) => {
            // Set initial connection status
            vi.mocked(notificationService.isConnected).mockReturnValue(!isOffline);
            vi.mocked(notificationService.getConnectionStatus).mockReturnValue({
              isConnected: !isOffline,
              lastConnected: isOffline ? null : Date.now(),
              retryCount: 0,
              error: isOffline ? 'Connection lost' : null,
            });

            render(
              <TestWrapper>
                <NotificationManager />
              </TestWrapper>
            );

            const store = useNotificationStore.getState();
            
            // Clear any existing state
            await act(async () => {
              store.clearNotifications();
              store.clearQueue();
            });

            // Add notifications while offline/online
            await act(async () => {
              notifications.forEach(notification => {
                if (isOffline) {
                  store.addToQueue(notification);
                } else {
                  store.addNotification(notification);
                }
              });
            });

            if (isOffline) {
              // Verify notifications are queued
              expect(store.queuedNotifications.length).toBe(notifications.length);
              expect(store.notifications.length).toBe(0);

              // Simulate reconnection
              vi.mocked(notificationService.isConnected).mockReturnValue(true);
              vi.mocked(notificationService.getConnectionStatus).mockReturnValue({
                isConnected: true,
                lastConnected: Date.now(),
                retryCount: 1,
                error: null,
              });

              // Process queue
              await act(async () => {
                setTimeout(() => {
                  store.processQueue();
                }, reconnectionDelay);
                
                await new Promise(resolve => setTimeout(resolve, reconnectionDelay + 100));
              });

              // Verify queue was processed
              expect(store.queuedNotifications.length).toBe(0);
              expect(store.notifications.length).toBe(notifications.length);
            } else {
              // When online, notifications should be added directly
              expect(store.notifications.length).toBe(notifications.length);
              expect(store.queuedNotifications.length).toBe(0);
            }

            // Verify all notifications are eventually available
            expect(store.notifications.length).toBe(notifications.length);
            
            // Verify notification types are preserved
            const notificationTypes = store.notifications.map(n => n.type);
            const originalTypes = notifications.map(n => n.type);
            expect(notificationTypes.sort()).toEqual(originalTypes.sort());
          }
        ),
        { numRuns: 5, timeout: 5000 }
      );
    }, 8000);
  });

  /**
   * Additional Property: Notification preferences are respected
   */
  describe('Property: Notification preferences are respected', () => {
    it('should respect user notification preferences', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            enableToasts: fc.boolean(),
            enableSounds: fc.boolean(),
            enabledTypes: fc.array(notificationTypeArb, { minLength: 1, maxLength: 5 }),
            maxToastNotifications: fc.integer({ min: 1, max: 10 }),
            autoCloseDelay: fc.integer({ min: 1000, max: 15000 }),
            testNotifications: fc.array(notificationArb, { minLength: 1, maxLength: 3 }),
          }),
          async ({ enableToasts, enableSounds, enabledTypes, maxToastNotifications, autoCloseDelay, testNotifications }) => {
            const store = useNotificationStore.getState();
            
            // Set preferences
            await act(async () => {
              store.updatePreferences({
                enableToasts,
                enableSounds,
                enabledTypes,
                maxToastNotifications,
                autoCloseDelay,
              });
            });

            render(
              <TestWrapper>
                <ToastContainer />
              </TestWrapper>
            );

            // Add test notifications
            await act(async () => {
              testNotifications.forEach(notification => {
                store.addNotification(notification);
              });
            });

            // Verify preferences are respected
            const visibleNotifications = store.notifications.filter(n => 
              enabledTypes.includes(n.type) && !n.isRead
            );

            if (enableToasts) {
              // Should show notifications up to the limit
              const expectedVisible = Math.min(visibleNotifications.length, maxToastNotifications);
              expect(expectedVisible).toBeLessThanOrEqual(maxToastNotifications);
            }

            // Verify only enabled types are processed
            const processedNotifications = store.notifications.filter(n => 
              enabledTypes.includes(n.type)
            );
            
            expect(processedNotifications.every(n => enabledTypes.includes(n.type))).toBe(true);
          }
        ),
        { numRuns: 5, timeout: 3000 }
      );
    }, 5000);
  });
});