import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { 
  cryptoService, 
  CryptoType, 
  SwapStatus,
  SupportedCurrency, 
  ExchangeRate, 
  SwapQuote, 
  CryptoSwap,
  SwapExecutionResult,
  SwapHistoryFilter
} from '../services/cryptoService';

interface CryptoState {
  // Supported currencies
  supportedCurrencies: SupportedCurrency[];
  loadingSupportedCurrencies: boolean;
  
  // Exchange rates
  exchangeRates: Record<string, ExchangeRate>;
  loadingRates: boolean;
  
  // Current swap quote
  currentQuote: SwapQuote | null;
  loadingQuote: boolean;
  
  // Swap execution
  executingSwap: boolean;
  lastSwapResult: SwapExecutionResult | null;
  
  // Swap history
  swapHistory: CryptoSwap[];
  swapHistoryTotal: number;
  loadingHistory: boolean;
  historyPage: number;
  historyFilters: SwapHistoryFilter;
  
  // Selected swap details
  selectedSwap: CryptoSwap | null;
  loadingSwapDetails: boolean;
  
  // UI state
  showSwapModal: boolean;
  showHistoryModal: boolean;
  showSwapDetailsModal: boolean;
  
  // Actions
  loadSupportedCurrencies: () => Promise<void>;
  loadExchangeRates: (baseCurrency?: keyof CryptoType, forceRefresh?: boolean) => Promise<void>;
  getSwapQuote: (fromCurrency: keyof CryptoType, toCurrency: keyof CryptoType, fromAmount: number) => Promise<void>;
  executeSwap: (fromCurrency: keyof CryptoType, toCurrency: keyof CryptoType, fromAmount: number, quoteId?: string, userNotes?: string) => Promise<SwapExecutionResult>;
  loadSwapHistory: (page?: number, filters?: SwapHistoryFilter) => Promise<void>;
  loadSwapDetails: (swapId: string) => Promise<void>;
  cancelSwap: (swapId: string) => Promise<boolean>;
  
  // UI actions
  setShowSwapModal: (show: boolean) => void;
  setShowHistoryModal: (show: boolean) => void;
  setShowSwapDetailsModal: (show: boolean) => void;
  setHistoryFilters: (filters: SwapHistoryFilter) => void;
  clearCurrentQuote: () => void;
  clearLastSwapResult: () => void;
}

export const useCryptoStore = create<CryptoState>()(
  devtools(
    (set, get) => ({
      // Initial state
      supportedCurrencies: [],
      loadingSupportedCurrencies: false,
      exchangeRates: {},
      loadingRates: false,
      currentQuote: null,
      loadingQuote: false,
      executingSwap: false,
      lastSwapResult: null,
      swapHistory: [],
      swapHistoryTotal: 0,
      loadingHistory: false,
      historyPage: 1,
      historyFilters: {},
      selectedSwap: null,
      loadingSwapDetails: false,
      showSwapModal: false,
      showHistoryModal: false,
      showSwapDetailsModal: false,

      // Actions
      loadSupportedCurrencies: async () => {
        set({ loadingSupportedCurrencies: true });
        try {
          const currencies = await cryptoService.getSupportedCurrencies();
          set({ supportedCurrencies: currencies });
        } catch (error) {
          console.error('Failed to load supported currencies:', error);
        } finally {
          set({ loadingSupportedCurrencies: false });
        }
      },

      loadExchangeRates: async (baseCurrency = CryptoType.SWUBS, forceRefresh = false) => {
        set({ loadingRates: true });
        try {
          const response = await cryptoService.getAllExchangeRates(baseCurrency, forceRefresh);
          const ratesMap: Record<string, ExchangeRate> = {};
          
          response.rates.forEach(rate => {
            const key = `${rate.from_currency}_${rate.to_currency}`;
            ratesMap[key] = rate;
          });
          
          set({ exchangeRates: ratesMap });
        } catch (error) {
          console.error('Failed to load exchange rates:', error);
        } finally {
          set({ loadingRates: false });
        }
      },

      getSwapQuote: async (fromCurrency, toCurrency, fromAmount) => {
        set({ loadingQuote: true, currentQuote: null });
        try {
          const quote = await cryptoService.getSwapQuote(fromCurrency, toCurrency, fromAmount);
          set({ currentQuote: quote });
        } catch (error) {
          console.error('Failed to get swap quote:', error);
          throw error;
        } finally {
          set({ loadingQuote: false });
        }
      },

      executeSwap: async (fromCurrency, toCurrency, fromAmount, quoteId, userNotes) => {
        set({ executingSwap: true, lastSwapResult: null });
        try {
          const swapRequest = {
            from_currency: fromCurrency,
            to_currency: toCurrency,
            from_amount: fromAmount,
            quote_id: quoteId,
            user_notes: userNotes,
          };
          
          const result = await cryptoService.executeSwap(swapRequest);
          set({ lastSwapResult: result });
          
          // Clear current quote after execution
          set({ currentQuote: null });
          
          // Reload swap history if successful
          if (result.success) {
            get().loadSwapHistory();
          }
          
          return result;
        } catch (error) {
          console.error('Failed to execute swap:', error);
          const errorResult: SwapExecutionResult = {
            success: false,
            status: SwapStatus.FAILED,
            message: error instanceof Error ? error.message : 'Failed to execute swap',
          };
          set({ lastSwapResult: errorResult });
          return errorResult;
        } finally {
          set({ executingSwap: false });
        }
      },

      loadSwapHistory: async (page = 1, filters = {}) => {
        set({ loadingHistory: true });
        try {
          const response = await cryptoService.getSwapHistory(page, 20, filters);
          
          if (page === 1) {
            set({ 
              swapHistory: response.swaps,
              swapHistoryTotal: response.total_count,
              historyPage: page,
              historyFilters: filters,
            });
          } else {
            // Append to existing history for pagination
            set(state => ({
              swapHistory: [...state.swapHistory, ...response.swaps],
              historyPage: page,
            }));
          }
        } catch (error) {
          console.error('Failed to load swap history:', error);
        } finally {
          set({ loadingHistory: false });
        }
      },

      loadSwapDetails: async (swapId) => {
        set({ loadingSwapDetails: true, selectedSwap: null });
        try {
          const swap = await cryptoService.getSwapDetails(swapId);
          set({ selectedSwap: swap });
        } catch (error) {
          console.error('Failed to load swap details:', error);
        } finally {
          set({ loadingSwapDetails: false });
        }
      },

      cancelSwap: async (swapId) => {
        try {
          const result = await cryptoService.cancelSwap(swapId);
          
          if (result.success) {
            // Update the swap in history
            set(state => ({
              swapHistory: state.swapHistory.map(swap =>
                swap.id === swapId 
                  ? { ...swap, status: SwapStatus.CANCELLED }
                  : swap
              ),
              selectedSwap: state.selectedSwap?.id === swapId
                ? { ...state.selectedSwap, status: SwapStatus.CANCELLED }
                : state.selectedSwap,
            }));
          }
          
          return result.success;
        } catch (error) {
          console.error('Failed to cancel swap:', error);
          return false;
        }
      },

      // UI actions
      setShowSwapModal: (show) => set({ showSwapModal: show }),
      setShowHistoryModal: (show) => set({ showHistoryModal: show }),
      setShowSwapDetailsModal: (show) => set({ showSwapDetailsModal: show }),
      
      setHistoryFilters: (filters) => {
        set({ historyFilters: filters });
        get().loadSwapHistory(1, filters);
      },
      
      clearCurrentQuote: () => set({ currentQuote: null }),
      clearLastSwapResult: () => set({ lastSwapResult: null }),
    }),
    {
      name: 'crypto-store',
    }
  )
);