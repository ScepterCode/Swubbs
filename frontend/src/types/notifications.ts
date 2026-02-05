// Notification system types
export interface NotificationBase {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: number;
  isRead: boolean;
  priority: NotificationPriority;
  autoClose?: boolean;
  duration?: number;
  actions?: NotificationAction[];
}

export type NotificationType = 
  | 'balance_change'
  | 'transaction_update'
  | 'escrow_update'
  | 'referral_new'
  | 'commission_earned'
  | 'system'
  | 'error'
  | 'success'
  | 'info'
  | 'warning';

export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface NotificationAction {
  id: string;
  label: string;
  action: () => void;
  style?: 'primary' | 'secondary' | 'danger';
}

// Specific notification types
export interface BalanceChangeNotification extends NotificationBase {
  type: 'balance_change';
  data: {
    oldAmount: number;
    newAmount: number;
    change: number;
    reason: string;
  };
}

export interface TransactionUpdateNotification extends NotificationBase {
  type: 'transaction_update';
  data: {
    transactionId: string;
    transactionType: string;
    amount: number;
    status: string;
    fromUserId?: string;
    toUserId?: string;
  };
}

export interface EscrowUpdateNotification extends NotificationBase {
  type: 'escrow_update';
  data: {
    escrowId: string;
    status: string;
    amount: number;
    buyerId: string;
    sellerId: string;
    productName?: string;
  };
}

export interface ReferralNotification extends NotificationBase {
  type: 'referral_new';
  data: {
    referralId: string;
    referredUserId: string;
    referredUserPhone?: string;
    level: number;
  };
}

export interface CommissionNotification extends NotificationBase {
  type: 'commission_earned';
  data: {
    commissionId: string;
    amount: number;
    level: number;
    transactionId: string;
    referredUserId: string;
  };
}

export type AppNotification = 
  | BalanceChangeNotification
  | TransactionUpdateNotification
  | EscrowUpdateNotification
  | ReferralNotification
  | CommissionNotification
  | NotificationBase;

// Notification state and management
export interface NotificationState {
  notifications: AppNotification[];
  unreadCount: number;
  isConnected: boolean;
  lastConnectionTime: number | null;
  connectionRetryCount: number;
  maxRetries: number;
  retryDelay: number;
  queuedNotifications: AppNotification[];
  preferences: NotificationPreferences;
}

export interface NotificationPreferences {
  enableToasts: boolean;
  enableSounds: boolean;
  enablePush: boolean;
  autoCloseDelay: number;
  maxToastNotifications: number;
  enabledTypes: NotificationType[];
  quietHours: {
    enabled: boolean;
    startTime: string; // HH:MM format
    endTime: string; // HH:MM format
  };
}

// Real-time subscription types
export interface RealtimeSubscription {
  channel: string;
  table: string;
  filter?: string;
  event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  callback: (payload: any) => void;
}

export interface ConnectionStatus {
  isConnected: boolean;
  lastConnected: number | null;
  retryCount: number;
  error: string | null;
}

// Notification queue for offline scenarios
export interface NotificationQueue {
  pending: AppNotification[];
  failed: AppNotification[];
  maxSize: number;
  retryAttempts: number;
}