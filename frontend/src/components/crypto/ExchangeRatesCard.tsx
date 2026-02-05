import React, { useState, useEffect } from 'react';
import { RefreshCcwIcon, TrendingUpIcon, TrendingDownIcon } from 'lucide-react';
import { useCryptoStore } from '../../stores/cryptoStore';
import { CryptoType, cryptoService } from '../../services/cryptoService';

export const ExchangeRatesCard: React.FC = () => {
  const [baseCurrency, setBaseCurrency] = useState<keyof CryptoType>(CryptoType.SWUBS);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const {
    supportedCurrencies,
    exchangeRates,
    loadingRates,
    loadExchangeRates,
  } = useCryptoStore();

  useEffect(() => {
    loadExchangeRates(baseCurrency);
  }, [baseCurrency, loadExchangeRates]);

  const handleRefreshRates = async () => {
    await loadExchangeRates(baseCurrency, true);
    setLastRefresh(new Date());
  };

  const getRateForCurrency = (currency: keyof CryptoType) => {
    const key = `${baseCurrency}_${currency}`;
    return exchangeRates[key];
  };

  const formatRate = (rate: number, currency: keyof CryptoType) => {
    // Format based on currency type
    if (currency === CryptoType.NAIRA) {
      return rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } else if (currency === CryptoType.BITCOIN) {
      return rate.toFixed(8);
    } else if (currency === CryptoType.ETHEREUM) {
      return rate.toFixed(6);
    } else if (currency === CryptoType.USDT) {
      return rate.toFixed(4);
    } else {
      return rate.toFixed(2);
    }
  };

  const getTimeAgo = (date: Date) => {
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffInSeconds < 60) {
      return 'Just now';
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    } else if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    } else {
      const days = Math.floor(diffInSeconds / 86400);
      return `${days} day${days > 1 ? 's' : ''} ago`;
    }
  };

  const availableCurrencies = supportedCurrencies.filter(
    currency => currency.currency !== baseCurrency && currency.is_available
  );

  return (
    <div className="bg-white rounded-lg shadow-sm border">
      {/* Header */}
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Exchange Rates</h3>
            <p className="text-sm text-gray-500 mt-1">
              Last updated: {getTimeAgo(lastRefresh)}
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value as keyof CryptoType)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {supportedCurrencies.map((currency) => (
                <option key={currency.currency} value={currency.currency}>
                  {currency.symbol}
                </option>
              ))}
            </select>
            <button
              onClick={handleRefreshRates}
              disabled={loadingRates}
              className="flex items-center px-3 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCcwIcon className={`h-4 w-4 mr-2 ${loadingRates ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Rates Grid */}
      <div className="p-6">
        {loadingRates ? (
          <div className="text-center py-8">
            <RefreshCcwIcon className="h-8 w-8 text-gray-400 animate-spin mx-auto mb-4" />
            <p className="text-gray-500">Loading exchange rates...</p>
          </div>
        ) : availableCurrencies.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500">No exchange rates available</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableCurrencies.map((currency) => {
              const rate = getRateForCurrency(currency.currency);
              
              return (
                <div
                  key={currency.currency}
                  className="p-4 border border-gray-200 rounded-lg hover:border-gray-300 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center">
                      <div className="text-lg font-semibold text-gray-900">
                        {currency.symbol}
                      </div>
                    </div>
                    {rate && (
                      <div className="text-xs text-gray-500">
                        {rate.provider}
                      </div>
                    )}
                  </div>
                  
                  <div className="text-sm text-gray-600 mb-3">
                    {currency.name}
                  </div>
                  
                  {rate ? (
                    <div>
                      <div className="text-xl font-bold text-gray-900 mb-1">
                        {formatRate(rate.rate, currency.currency)}
                      </div>
                      <div className="text-xs text-gray-500">
                        1 {cryptoService.getCurrencyName(baseCurrency)} = {formatRate(rate.rate, currency.currency)} {currency.symbol}
                      </div>
                      <div className="text-xs text-gray-400 mt-2">
                        Updated: {new Date(rate.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-gray-400">
                      Rate not available
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rate Disclaimer */}
      <div className="px-6 pb-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-start">
            <div className="text-yellow-600 text-sm">
              <div className="font-medium mb-1">Rate Information</div>
              <div>
                Exchange rates are indicative and may vary at the time of actual swap execution. 
                Rates are cached for 5 minutes and sourced from multiple providers including Binance and Quidax.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};