import { supabase } from './supabase';

export interface CryptoType {
  BITCOIN: 'bitcoin';
  ETHEREUM: 'ethereum';
  USDT: 'usdt';
  NAIRA: 'naira';
  SWUBS: 'swubs';
}

export const CryptoType = {
  BITCOIN: 'bitcoin' as const,
  ETHEREUM: 'ethereum' as const,
  USDT: 'usdt' as const,
  NAIRA: 'naira' as const,
  SWUBS: 'swubs' as const,
};

export interface SwapStatus {
  PENDING: 'pending';
  PROCESSING: 'processing';
  COMPLETED: 'completed';
  FAILED: 'failed';
  CANCELLED: 'cancelled';
}

export const SwapStatus = {
  PENDING: 'pending' as const,
  PROCESSING: 'processing' as const,
  COMPLETED: 'completed' as const,
  FAILED: 'failed' as const,
  CANCELLED: 'cancelled' as const,
};

export interface SupportedCurrency {
  currency: keyof CryptoType;
  name: string;
  symbol: string;
  decimals: number;
  min_swap_amount: number;
  max_swap_amount: number;
  is_available: boolean;
}

export interface ExchangeRate {
  from_currency: keyof CryptoType;
  to_currency: keyof CryptoType;
  rate: number;
  provider: string;
  timestamp: string;
  expires_at: string;
}

export interface SwapQuote {
  from_currency: keyof CryptoType;
  to_currency: keyof CryptoType;
  from_amount: number;
  to_amount: number;
  exchange_rate: number;
  fee_amount: number;
  provider: string;
  quote_id: string;
  expires_at: string;
  estimated_completion?: string;
}

export interface SwapRequest {
  from_currency: keyof CryptoType;
  to_currency: keyof CryptoType;
  from_amount: number;
  quote_id?: string;
  user_notes?: string;
}

export interface CryptoSwap {
  id: string;
  user_id: string;
  from_currency: keyof CryptoType;
  to_currency: keyof CryptoType;
  from_amount: number;
  to_amount: number;
  exchange_rate: number;
  fee_amount: number;
  status: keyof SwapStatus;
  provider: string;
  external_id?: string;
  quote_id?: string;
  transaction_id?: string;
  error_message?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface SwapExecutionResult {
  success: boolean;
  swap_id?: string;
  external_id?: string;
  status: keyof SwapStatus;
  message: string;
  estimated_completion?: string;
  error_details?: Record<string, any>;
}

export interface SwapHistoryResponse {
  swaps: CryptoSwap[];
  total_count: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

export interface SwapHistoryFilter {
  status?: keyof SwapStatus;
  from_currency?: keyof CryptoType;
  to_currency?: keyof CryptoType;
  date_from?: string;
  date_to?: string;
}

class CryptoService {
  private baseUrl = '/api/v1/crypto';

  private async getAuthHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session?.access_token}`,
    };
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Network error' }));
      throw new Error(error.detail || `HTTP ${response.status}`);
    }
    return response.json();
  }

  async getSupportedCurrencies(): Promise<SupportedCurrency[]> {
    const response = await fetch(`${this.baseUrl}/currencies`);
    return this.handleResponse<SupportedCurrency[]>(response);
  }

  async getExchangeRate(
    fromCurrency: keyof CryptoType,
    toCurrency: keyof CryptoType,
    forceRefresh = false
  ): Promise<ExchangeRate> {
    const params = new URLSearchParams();
    if (forceRefresh) params.append('force_refresh', 'true');
    
    const response = await fetch(
      `${this.baseUrl}/rates/${fromCurrency}/${toCurrency}?${params}`
    );
    return this.handleResponse<ExchangeRate>(response);
  }

  async getAllExchangeRates(
    baseCurrency: keyof CryptoType = CryptoType.SWUBS,
    forceRefresh = false
  ): Promise<{
    base_currency: keyof CryptoType;
    rates: ExchangeRate[];
    last_updated?: string;
    cache_expires_at?: string;
  }> {
    const params = new URLSearchParams({
      base_currency: baseCurrency,
    });
    if (forceRefresh) params.append('force_refresh', 'true');
    
    const response = await fetch(`${this.baseUrl}/rates/all?${params}`);
    return this.handleResponse(response);
  }

  async getSwapQuote(
    fromCurrency: keyof CryptoType,
    toCurrency: keyof CryptoType,
    fromAmount: number
  ): Promise<SwapQuote> {
    const params = new URLSearchParams({
      from_currency: fromCurrency,
      to_currency: toCurrency,
      from_amount: fromAmount.toString(),
    });

    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}/quote?${params}`, {
      method: 'POST',
      headers,
    });
    return this.handleResponse<SwapQuote>(response);
  }

  async executeSwap(swapRequest: SwapRequest): Promise<SwapExecutionResult> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}/swap`, {
      method: 'POST',
      headers,
      body: JSON.stringify(swapRequest),
    });
    return this.handleResponse<SwapExecutionResult>(response);
  }

  async getSwapHistory(
    page = 1,
    pageSize = 20,
    filters: SwapHistoryFilter = {}
  ): Promise<SwapHistoryResponse> {
    const params = new URLSearchParams({
      page: page.toString(),
      page_size: pageSize.toString(),
    });

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, value.toString());
      }
    });

    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}/swaps?${params}`, {
      headers,
    });
    return this.handleResponse<SwapHistoryResponse>(response);
  }

  async getSwapDetails(swapId: string): Promise<CryptoSwap> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}/swaps/${swapId}`, {
      headers,
    });
    return this.handleResponse<CryptoSwap>(response);
  }

  async cancelSwap(swapId: string): Promise<{
    success: boolean;
    message: string;
    swap_id: string;
  }> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}/swap/${swapId}/cancel`, {
      method: 'POST',
      headers,
    });
    return this.handleResponse(response);
  }

  // Utility methods
  formatCurrency(amount: number, currency: keyof CryptoType): string {
    const currencyConfig = {
      [CryptoType.BITCOIN]: { decimals: 8, symbol: 'BTC' },
      [CryptoType.ETHEREUM]: { decimals: 8, symbol: 'ETH' },
      [CryptoType.USDT]: { decimals: 6, symbol: 'USDT' },
      [CryptoType.NAIRA]: { decimals: 2, symbol: '₦' },
      [CryptoType.SWUBS]: { decimals: 2, symbol: 'SWUBS' },
    };

    const config = currencyConfig[currency];
    const formatted = amount.toFixed(config.decimals);
    
    if (currency === CryptoType.NAIRA) {
      return `${config.symbol}${formatted}`;
    }
    return `${formatted} ${config.symbol}`;
  }

  getCurrencyName(currency: keyof CryptoType): string {
    const names = {
      [CryptoType.BITCOIN]: 'Bitcoin',
      [CryptoType.ETHEREUM]: 'Ethereum',
      [CryptoType.USDT]: 'Tether USD',
      [CryptoType.NAIRA]: 'Nigerian Naira',
      [CryptoType.SWUBS]: 'Swubs Token',
    };
    return names[currency];
  }

  getStatusColor(status: keyof SwapStatus): string {
    const colors = {
      [SwapStatus.PENDING]: 'text-yellow-600 bg-yellow-50',
      [SwapStatus.PROCESSING]: 'text-blue-600 bg-blue-50',
      [SwapStatus.COMPLETED]: 'text-green-600 bg-green-50',
      [SwapStatus.FAILED]: 'text-red-600 bg-red-50',
      [SwapStatus.CANCELLED]: 'text-gray-600 bg-gray-50',
    };
    return colors[status];
  }

  getStatusText(status: keyof SwapStatus): string {
    const texts = {
      [SwapStatus.PENDING]: 'Pending',
      [SwapStatus.PROCESSING]: 'Processing',
      [SwapStatus.COMPLETED]: 'Completed',
      [SwapStatus.FAILED]: 'Failed',
      [SwapStatus.CANCELLED]: 'Cancelled',
    };
    return texts[status];
  }
}

export const cryptoService = new CryptoService();