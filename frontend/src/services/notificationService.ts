import { supabase } from './supabase';
import { 
  AppNotification, 
  NotificationState, 
  NotificationPreferences,
  RealtimeSubscription,
  ConnectionStatus,
  NotificationType,
  BalanceChangeNotification,
  TransactionUpdateNotification,
  EscrowUpdateNotification,
  ReferralNotification,
  CommissionNotification
} from '../types/notifications';
import { Balance, Transaction, Escrow, Commission } from '../types';

class NotificationService {
  private subscriptions: Map<string, any> = new Map();
  private connectionStatus: ConnectionStatus = {
    isConnected: false,
    lastConnected: null,
    retryCount: 0,
    error: null,
  };
  private maxRetries = 5;
  private retryDelay = 1000; // Start with 1 second
  private retryTimeout: NodeJS.Timeout | null = null;
  private listeners: Map<string, ((notification: AppNotification) => void)[]> = new Map();
  private connectionListeners: ((status: ConnectionStatus) => void)[] = [];

  // Default notification preferences
  private defaultPreferences: NotificationPreferences = {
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

  constructor() {
    this.initializeConnection();
  }

  private initializeConnection() {
    // Monitor Supabase connection status
    supabase.realtime.onOpen(() => {
      this.connectionStatus = {
        isConnected: true,
        lastConnected: Date.now(),
        retryCount: 0,
        error: null,
      };
      this.notifyConnectionListeners();
      console.log('Realtime connection established');
    });

    supabase.realtime.onClose(() => {
      this.connectionStatus.isConnected = false;
      this.notifyConnectionListeners();
      console.log('Realtime connection closed');
      this.handleReconnection();
    });

    supabase.realtime.onError((error) => {
      this.connectionStatus.error = error.message;
      this.connectionStatus.isConnected = false;
      this.notifyConnectionListeners();
      console.error('Realtime connection error:', error);
      this.handleReconnection();
    });
  }

  private handleReconnection() {
    if (this.connectionStatus.retryCount >= this.maxRetries) {
      console.error('Max reconnection attempts reached');
      return;
    }

    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
    }

    const delay = this.retryDelay * Math.pow(2, this.connectionStatus.retryCount);
    
    this.retryTimeout = setTimeout(() => {
      this.connectionStatus.retryCount++;
      console.log(`Attempting reconnection (${this.connectionStatus.retryCount}/${this.maxRetries})`);
      
      // Reestablish all subscriptions
      this.reestablishSubscriptions();
    }, delay);
  }

  private reestablishSubscriptions() {
    const subscriptionEntries = Array.from(this.subscriptions.entries());
    this.subscriptions.clear();

    subscriptionEntries.forEach(([key, subscription]) => {
      // Extract subscription details and recreate
      const [userId, type] = key.split(':');
      switch (type) {
        case 'balance':
          this.subscribeToBalanceChanges(userId);
          break;
        case 'transactions':
          this.subscribeToTransactionUpdates(userId);
          break;
        case 'escrows':
          this.subscribeToEscrowUpdates(userId);
          break;
        case 'referrals':
          this.subscribeToReferralUpdates(userId);
          break;
        case 'commissions':
          this.subscribeToCommissionUpdates(userId);
          break;
      }
    });
  }

  private notifyConnectionListeners() {
    this.connectionListeners.forEach(listener => listener(this.connectionStatus));
  }

  private generateNotificationId(): string {
    return `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private isQuietHours(preferences: NotificationPreferences): boolean {
    if (!preferences.quietHours.enabled) return false;

    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    const { startTime, endTime } = preferences.quietHours;
    
    if (startTime <= endTime) {
      return currentTime >= startTime && currentTime <= endTime;
    } else {
      // Quiet hours span midnight
      return currentTime >= startTime || currentTime <= endTime;
    }
  }

  private shouldShowNotification(type: NotificationType, preferences: NotificationPreferences): boolean {
    if (!preferences.enabledTypes.includes(type)) return false;
    if (this.isQuietHours(preferences)) return false;
    return true;
  }

  private notifyListeners(notification: AppNotification) {
    const typeListeners = this.listeners.get(notification.type) || [];
    const allListeners = this.listeners.get('*') || [];
    
    [...typeListeners, ...allListeners].forEach(listener => {
      try {
        listener(notification);
      } catch (error) {
        console.error('Error in notification listener:', error);
      }
    });
  }

  // Public API methods
  subscribeToBalanceChanges(userId: string): () => void {
    const subscriptionKey = `${userId}:balance`;
    
    if (this.subscriptions.has(subscriptionKey)) {
      return () => this.unsubscribe(subscriptionKey);
    }

    const channel = supabase
      .channel(`balance-changes-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'balances',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new && payload.old) {
            const oldAmount = parseFloat(payload.old.amount);
            const newAmount = parseFloat(payload.new.amount);
            const change = newAmount - oldAmount;

            const notification: BalanceChangeNotification = {
              id: this.generateNotificationId(),
              type: 'balance_change',
              title: change > 0 ? 'Balance Increased' : 'Balance Updated',
              message: `Your balance ${change > 0 ? 'increased' : 'changed'} by ₦${Math.abs(change).toFixed(2)}`,
              timestamp: Date.now(),
              isRead: false,
              priority: 'medium',
              autoClose: true,
              duration: 5000,
              data: {
                oldAmount,
                newAmount,
                change,
                reason: 'balance_update',
              },
            };

            this.notifyListeners(notification);
          }
        }
      )
      .subscribe();

    this.subscriptions.set(subscriptionKey, channel);
    return () => this.unsubscribe(subscriptionKey);
  }

  subscribeToTransactionUpdates(userId: string): () => void {
    const subscriptionKey = `${userId}:transactions`;
    
    if (this.subscriptions.has(subscriptionKey)) {
      return () => this.unsubscribe(subscriptionKey);
    }

    const channel = supabase
      .channel(`transaction-updates-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'transactions',
          filter: `or(from_user_id.eq.${userId},to_user_id.eq.${userId})`,
        },
        (payload) => {
          if (payload.new) {
            const transaction = payload.new;
            const isReceiver = transaction.to_user_id === userId;
            const isSender = transaction.from_user_id === userId;

            let title = 'Transaction Update';
            let message = `Transaction ${transaction.status}`;

            if (transaction.status === 'completed') {
              if (isReceiver) {
                title = 'Payment Received';
                message = `You received ₦${parseFloat(transaction.amount).toFixed(2)}`;
              } else if (isSender) {
                title = 'Payment Sent';
                message = `You sent ₦${parseFloat(transaction.amount).toFixed(2)}`;
              }
            } else if (transaction.status === 'failed') {
              title = 'Transaction Failed';
              message = `Transaction of ₦${parseFloat(transaction.amount).toFixed(2)} failed`;
            }

            const notification: TransactionUpdateNotification = {
              id: this.generateNotificationId(),
              type: 'transaction_update',
              title,
              message,
              timestamp: Date.now(),
              isRead: false,
              priority: transaction.status === 'failed' ? 'high' : 'medium',
              autoClose: true,
              duration: 6000,
              data: {
                transactionId: transaction.id,
                transactionType: transaction.type,
                amount: parseFloat(transaction.amount),
                status: transaction.status,
                fromUserId: transaction.from_user_id,
                toUserId: transaction.to_user_id,
              },
            };

            this.notifyListeners(notification);
          }
        }
      )
      .subscribe();

    this.subscriptions.set(subscriptionKey, channel);
    return () => this.unsubscribe(subscriptionKey);
  }

  subscribeToEscrowUpdates(userId: string): () => void {
    const subscriptionKey = `${userId}:escrows`;
    
    if (this.subscriptions.has(subscriptionKey)) {
      return () => this.unsubscribe(subscriptionKey);
    }

    const channel = supabase
      .channel(`escrow-updates-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'escrows',
          filter: `or(buyer_id.eq.${userId},seller_id.eq.${userId})`,
        },
        (payload) => {
          if (payload.new) {
            const escrow = payload.new;
            const isBuyer = escrow.buyer_id === userId;
            const isSeller = escrow.seller_id === userId;

            let title = 'Escrow Update';
            let message = `Escrow status: ${escrow.status}`;

            if (escrow.status === 'released' && isSeller) {
              title = 'Payment Released';
              message = `You received ₦${parseFloat(escrow.amount).toFixed(2)} from escrow`;
            } else if (escrow.status === 'expired' && isBuyer) {
              title = 'Escrow Expired';
              message = `₦${parseFloat(escrow.amount).toFixed(2)} returned to your wallet`;
            } else if (escrow.status === 'disputed') {
              title = 'Escrow Disputed';
              message = 'Escrow is under review';
            }

            const notification: EscrowUpdateNotification = {
              id: this.generateNotificationId(),
              type: 'escrow_update',
              title,
              message,
              timestamp: Date.now(),
              isRead: false,
              priority: escrow.status === 'disputed' ? 'high' : 'medium',
              autoClose: true,
              duration: 7000,
              data: {
                escrowId: escrow.id,
                status: escrow.status,
                amount: parseFloat(escrow.amount),
                buyerId: escrow.buyer_id,
                sellerId: escrow.seller_id,
              },
            };

            this.notifyListeners(notification);
          }
        }
      )
      .subscribe();

    this.subscriptions.set(subscriptionKey, channel);
    return () => this.unsubscribe(subscriptionKey);
  }

  subscribeToReferralUpdates(userId: string): () => void {
    const subscriptionKey = `${userId}:referrals`;
    
    if (this.subscriptions.has(subscriptionKey)) {
      return () => this.unsubscribe(subscriptionKey);
    }

    const channel = supabase
      .channel(`referral-updates-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'referrals',
          filter: `referrer_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new) {
            const referral = payload.new;

            const notification: ReferralNotification = {
              id: this.generateNotificationId(),
              type: 'referral_new',
              title: 'New Referral!',
              message: `Someone joined using your referral code`,
              timestamp: Date.now(),
              isRead: false,
              priority: 'medium',
              autoClose: true,
              duration: 6000,
              data: {
                referralId: referral.id,
                referredUserId: referral.referred_id,
                level: referral.level,
              },
            };

            this.notifyListeners(notification);
          }
        }
      )
      .subscribe();

    this.subscriptions.set(subscriptionKey, channel);
    return () => this.unsubscribe(subscriptionKey);
  }

  subscribeToCommissionUpdates(userId: string): () => void {
    const subscriptionKey = `${userId}:commissions`;
    
    if (this.subscriptions.has(subscriptionKey)) {
      return () => this.unsubscribe(subscriptionKey);
    }

    const channel = supabase
      .channel(`commission-updates-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'commissions',
          filter: `referrer_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new) {
            const commission = payload.new;

            const notification: CommissionNotification = {
              id: this.generateNotificationId(),
              type: 'commission_earned',
              title: 'Commission Earned!',
              message: `You earned ₦${parseFloat(commission.amount).toFixed(2)} commission`,
              timestamp: Date.now(),
              isRead: false,
              priority: 'medium',
              autoClose: true,
              duration: 6000,
              data: {
                commissionId: commission.id,
                amount: parseFloat(commission.amount),
                level: commission.level,
                transactionId: commission.transaction_id,
                referredUserId: commission.referred_id,
              },
            };

            this.notifyListeners(notification);
          }
        }
      )
      .subscribe();

    this.subscriptions.set(subscriptionKey, channel);
    return () => this.unsubscribe(subscriptionKey);
  }

  subscribeToAllUpdates(userId: string): () => void {
    const unsubscribeFunctions = [
      this.subscribeToBalanceChanges(userId),
      this.subscribeToTransactionUpdates(userId),
      this.subscribeToEscrowUpdates(userId),
      this.subscribeToReferralUpdates(userId),
      this.subscribeToCommissionUpdates(userId),
    ];

    return () => {
      unsubscribeFunctions.forEach(unsubscribe => unsubscribe());
    };
  }

  private unsubscribe(subscriptionKey: string) {
    const channel = this.subscriptions.get(subscriptionKey);
    if (channel) {
      supabase.removeChannel(channel);
      this.subscriptions.delete(subscriptionKey);
    }
  }

  unsubscribeAll() {
    this.subscriptions.forEach((channel) => {
      supabase.removeChannel(channel);
    });
    this.subscriptions.clear();
  }

  // Event listeners
  addEventListener(type: NotificationType | '*', listener: (notification: AppNotification) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type)!.push(listener);
  }

  removeEventListener(type: NotificationType | '*', listener: (notification: AppNotification) => void) {
    const typeListeners = this.listeners.get(type);
    if (typeListeners) {
      const index = typeListeners.indexOf(listener);
      if (index > -1) {
        typeListeners.splice(index, 1);
      }
    }
  }

  addConnectionListener(listener: (status: ConnectionStatus) => void) {
    this.connectionListeners.push(listener);
  }

  removeConnectionListener(listener: (status: ConnectionStatus) => void) {
    const index = this.connectionListeners.indexOf(listener);
    if (index > -1) {
      this.connectionListeners.splice(index, 1);
    }
  }

  // Connection status
  getConnectionStatus(): ConnectionStatus {
    return { ...this.connectionStatus };
  }

  isConnected(): boolean {
    return this.connectionStatus.isConnected;
  }

  // Manual reconnection
  reconnect() {
    this.connectionStatus.retryCount = 0;
    this.reestablishSubscriptions();
  }

  // Preferences management
  getDefaultPreferences(): NotificationPreferences {
    return { ...this.defaultPreferences };
  }
}

export const notificationService = new NotificationService();