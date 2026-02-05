import type { Balance, Transaction, TransferFormData } from '../types';

export interface OfflineAction {
  id: string;
  type: 'transfer' | 'balance_sync' | 'transaction_retry';
  data: any;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  status: 'pending' | 'failed' | 'completed';
}

export interface OfflineState {
  isOnline: boolean;
  lastOnlineAt: number | null;
  pendingActions: OfflineAction[];
  cachedData: {
    balance: Balance | null;
    transactions: Transaction[];
    lastCacheUpdate: number | null;
  };
}

class OfflineService {
  private static readonly STORAGE_KEY = 'swubs-offline-data';
  private static readonly ACTIONS_KEY = 'swubs-offline-actions';
  private static readonly MAX_RETRY_ATTEMPTS = 3;
  private static readonly RETRY_DELAY_BASE = 1000; // 1 second base delay
  
  private listeners: Set<(state: OfflineState) => void> = new Set();
  private state: OfflineState;
  private syncInProgress = false;

  constructor() {
    this.state = this.loadState();
    this.setupNetworkListeners();
    this.initializeOnlineStatus();
  }

  private loadState(): OfflineState {
    try {
      const stored = localStorage.getItem(OfflineService.STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...parsed,
          isOnline: navigator.onLine,
        };
      }
    } catch (error) {
      console.error('Failed to load offline state:', error);
    }

    return {
      isOnline: navigator.onLine,
      lastOnlineAt: navigator.onLine ? Date.now() : null,
      pendingActions: [],
      cachedData: {
        balance: null,
        transactions: [],
        lastCacheUpdate: null,
      },
    };
  }

  private saveState(): void {
    try {
      localStorage.setItem(OfflineService.STORAGE_KEY, JSON.stringify(this.state));
    } catch (error) {
      console.error('Failed to save offline state:', error);
    }
  }

  private setupNetworkListeners(): void {
    window.addEventListener('online', this.handleOnline.bind(this));
    window.addEventListener('offline', this.handleOffline.bind(this));
  }

  private initializeOnlineStatus(): void {
    // Double-check online status with a network request
    if (navigator.onLine) {
      this.verifyNetworkConnection();
    }
  }

  private async verifyNetworkConnection(): Promise<boolean> {
    try {
      // Try to fetch a small resource to verify actual connectivity
      const response = await fetch('/favicon.ico', {
        method: 'HEAD',
        cache: 'no-cache',
        signal: AbortSignal.timeout(5000), // 5 second timeout
      });
      
      const isOnline = response.ok;
      this.updateOnlineStatus(isOnline);
      return isOnline;
    } catch (error) {
      this.updateOnlineStatus(false);
      return false;
    }
  }

  private handleOnline(): void {
    console.log('Network connection restored');
    this.updateOnlineStatus(true);
    this.processPendingActions();
  }

  private handleOffline(): void {
    console.log('Network connection lost');
    this.updateOnlineStatus(false);
  }

  private updateOnlineStatus(isOnline: boolean): void {
    const wasOnline = this.state.isOnline;
    this.state.isOnline = isOnline;
    
    if (isOnline && !wasOnline) {
      this.state.lastOnlineAt = Date.now();
    }
    
    this.saveState();
    this.notifyListeners();
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => listener(this.state));
  }

  // Public API
  public getState(): OfflineState {
    return { ...this.state };
  }

  public isOnline(): boolean {
    return this.state.isOnline;
  }

  public subscribe(listener: (state: OfflineState) => void): () => void {
    this.listeners.add(listener);
    
    // Immediately notify with current state
    listener(this.state);
    
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Cache management
  public cacheBalance(balance: Balance): void {
    this.state.cachedData.balance = balance;
    this.state.cachedData.lastCacheUpdate = Date.now();
    this.saveState();
    this.notifyListeners();
  }

  public cacheTransactions(transactions: Transaction[]): void {
    this.state.cachedData.transactions = transactions;
    this.state.cachedData.lastCacheUpdate = Date.now();
    this.saveState();
    this.notifyListeners();
  }

  public getCachedBalance(): Balance | null {
    return this.state.cachedData.balance;
  }

  public getCachedTransactions(): Transaction[] {
    return this.state.cachedData.transactions;
  }

  public getLastCacheUpdate(): number | null {
    return this.state.cachedData.lastCacheUpdate;
  }

  // Action queuing for offline scenarios
  public queueAction(action: Omit<OfflineAction, 'id' | 'retryCount' | 'maxRetries' | 'status'>): string {
    const fullAction: OfflineAction = {
      id: `${action.type}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      retryCount: 0,
      maxRetries: OfflineService.MAX_RETRY_ATTEMPTS,
      status: 'pending',
      ...action,
    };

    this.state.pendingActions.push(fullAction);
    this.saveState();
    this.notifyListeners();

    console.log(`Queued offline action: ${action.type}`, fullAction);

    // If we're online, try to process immediately
    if (this.state.isOnline) {
      this.processPendingActions();
    }

    return fullAction.id;
  }

  public getQueuedActions(): OfflineAction[] {
    return [...this.state.pendingActions];
  }

  public isSyncing(): boolean {
    return this.syncInProgress;
  }

  public async processQueuedActions(): Promise<void> {
    if (this.syncInProgress || !this.state.isOnline || this.state.pendingActions.length === 0) {
      return;
    }

    this.syncInProgress = true;
    console.log(`Processing ${this.state.pendingActions.length} pending actions`);

    const actionsToProcess = [...this.state.pendingActions];
    
    for (const action of actionsToProcess) {
      if (action.status === 'completed') continue;

      try {
        await this.processAction(action);
        this.markActionCompleted(action.id);
      } catch (error) {
        console.error(`Failed to process action ${action.id}:`, error);
        this.handleActionFailure(action, error);
      }
    }

    this.syncInProgress = false;
    this.saveState();
    this.notifyListeners();
  }

  private async processAction(action: OfflineAction): Promise<void> {
    switch (action.type) {
      case 'transfer':
        await this.processTransferAction(action);
        break;
      case 'balance_sync':
        await this.processBalanceSyncAction(action);
        break;
      case 'transaction_retry':
        await this.processTransactionRetryAction(action);
        break;
      default:
        throw new Error(`Unknown action type: ${action.type}`);
    }
  }

  private async processTransferAction(action: OfflineAction): Promise<void> {
    const { walletService } = await import('./walletService');
    const transferData: TransferFormData = action.data;
    
    const result = await walletService.transferTokens(transferData);
    console.log(`Transfer action completed:`, result);
  }

  private async processBalanceSyncAction(action: OfflineAction): Promise<void> {
    const { walletService } = await import('./walletService');
    
    const result = await walletService.syncBalance();
    this.cacheBalance(result.balance);
    console.log(`Balance sync action completed:`, result);
  }

  private async processTransactionRetryAction(action: OfflineAction): Promise<void> {
    const { walletService } = await import('./walletService');
    const { transactionId } = action.data;
    
    const transaction = await walletService.getTransactionDetails(transactionId);
    console.log(`Transaction retry action completed:`, transaction);
  }

  private markActionCompleted(actionId: string): void {
    const actionIndex = this.state.pendingActions.findIndex(a => a.id === actionId);
    if (actionIndex >= 0) {
      this.state.pendingActions[actionIndex].status = 'completed';
      // Remove completed actions after a delay to allow for UI feedback
      setTimeout(() => {
        this.state.pendingActions = this.state.pendingActions.filter(a => a.id !== actionId);
        this.saveState();
        this.notifyListeners();
      }, 5000);
    }
  }

  private handleActionFailure(action: OfflineAction, error: any): void {
    action.retryCount++;
    
    if (action.retryCount >= action.maxRetries) {
      action.status = 'failed';
      console.error(`Action ${action.id} failed permanently after ${action.retryCount} attempts:`, error);
    } else {
      // Schedule retry with exponential backoff
      const delay = OfflineService.RETRY_DELAY_BASE * Math.pow(2, action.retryCount - 1);
      console.log(`Retrying action ${action.id} in ${delay}ms (attempt ${action.retryCount}/${action.maxRetries})`);
      
      setTimeout(() => {
        if (this.state.isOnline) {
          this.processPendingActions();
        }
      }, delay);
    }
  }

  // Utility methods
  public clearCompletedActions(): void {
    this.state.pendingActions = this.state.pendingActions.filter(
      action => action.status !== 'completed'
    );
    this.saveState();
    this.notifyListeners();
  }

  public clearFailedActions(): void {
    this.state.pendingActions = this.state.pendingActions.filter(
      action => action.status !== 'failed'
    );
    this.saveState();
    this.notifyListeners();
  }

  public getPendingActionsCount(): number {
    return this.state.pendingActions.filter(action => action.status === 'pending').length;
  }

  public getFailedActionsCount(): number {
    return this.state.pendingActions.filter(action => action.status === 'failed').length;
  }

  // Manual network check
  public async checkNetworkConnection(): Promise<boolean> {
    return await this.verifyNetworkConnection();
  }

  public handleSyncConflict(action: OfflineAction, error: any): void {
    console.warn(`Sync conflict for action ${action.id}:`, error);
    action.status = 'failed';
    this.saveState();
    this.notifyListeners();
  }
}

// Export singleton instance
export const offlineService = new OfflineService();