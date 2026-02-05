import React, { useState, useEffect } from 'react';
import { ArrowUpDownIcon, RefreshCcwIcon, ClockIcon, AlertCircleIcon } from 'lucide-react';
import { useCryptoStore } from '../../stores/cryptoStore';
import { useWalletStore } from '../../stores/walletStore';
import { CryptoType, cryptoService } from '../../services/cryptoService';

interface CryptoSwapInterfaceProps {
  onSwapComplete?: () => void;
}

export const CryptoSwapInterface: React.FC<CryptoSwapInterfaceProps> = ({ onSwapComplete }) => {
  const [fromCurrency, setFromCurrency] = useState<keyof CryptoType>(CryptoType.SWUBS);
  const [toCurrency, setToCurrency] = useState<keyof CryptoType>(CryptoType.NAIRA);
  const [fromAmount, setFromAmount] = useState<string>('');
  const [userNotes, setUserNotes] = useState<string>('');
  const [showConfirmation, setShowConfirmation] = useState(false);

  const {
    supportedCurrencies,
    loadingSupportedCurrencies,
    currentQuote,
    loadingQuote,
    executingSwap,
    lastSwapResult,
    loadSupportedCurrencies,
    getSwapQuote,
    executeSwap,
    clearCurrentQuote,
    clearLastSwapResult,
  } = useCryptoStore();

  const { balance } = useWalletStore();

  useEffect(() => {
    loadSupportedCurrencies();
  }, [loadSupportedCurrencies]);

  useEffect(() => {
    // Clear quote when currencies or amount change
    clearCurrentQuote();
  }, [fromCurrency, toCurrency, fromAmount, clearCurrentQuote]);

  const handleSwapCurrencies = () => {
    const temp = fromCurrency;
    setFromCurrency(toCurrency);
    setToCurrency(temp);
    clearCurrentQuote();
  };

  const handleGetQuote = async () => {
    if (!fromAmount || parseFloat(fromAmount) <= 0) {
      return;
    }

    try {
      await getSwapQuote(fromCurrency, toCurrency, parseFloat(fromAmount));
    } catch (error) {
      console.error('Failed to get quote:', error);
    }
  };

  const handleExecuteSwap = async () => {
    if (!currentQuote) return;

    try {
      const result = await executeSwap(
        fromCurrency,
        toCurrency,
        parseFloat(fromAmount),
        currentQuote.quote_id,
        userNotes
      );

      if (result.success) {
        setFromAmount('');
        setUserNotes('');
        setShowConfirmation(false);
        onSwapComplete?.();
      }
    } catch (error) {
      console.error('Failed to execute swap:', error);
    }
  };

  const isSwapDisabled = () => {
    if (!fromAmount || parseFloat(fromAmount) <= 0) return true;
    if (fromCurrency === CryptoType.SWUBS && balance && parseFloat(fromAmount) > balance.amount) return true;
    return false;
  };

  const getAvailableBalance = () => {
    if (fromCurrency === CryptoType.SWUBS && balance) {
      return balance.amount;
    }
    return null;
  };

  const formatTimeRemaining = (expiresAt: string) => {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diff = expires.getTime() - now.getTime();
    
    if (diff <= 0) return 'Expired';
    
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Crypto Swap</h2>
        <button
          onClick={() => clearLastSwapResult()}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Clear
        </button>
      </div>

      {/* Last swap result */}
      {lastSwapResult && (
        <div className={`mb-4 p-4 rounded-lg ${
          lastSwapResult.success 
            ? 'bg-green-50 border border-green-200' 
            : 'bg-red-50 border border-red-200'
        }`}>
          <div className="flex items-start">
            {lastSwapResult.success ? (
              <div className="text-green-600 text-sm">
                <div className="font-medium">Swap Successful!</div>
                <div>{lastSwapResult.message}</div>
              </div>
            ) : (
              <div className="text-red-600 text-sm">
                <div className="font-medium">Swap Failed</div>
                <div>{lastSwapResult.message}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* From Currency */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          From
        </label>
        <div className="flex space-x-3">
          <select
            value={fromCurrency}
            onChange={(e) => setFromCurrency(e.target.value as keyof CryptoType)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={loadingSupportedCurrencies}
          >
            {supportedCurrencies.map((currency) => (
              <option key={currency.currency} value={currency.currency}>
                {currency.name} ({currency.symbol})
              </option>
            ))}
          </select>
          <input
            type="number"
            value={fromAmount}
            onChange={(e) => setFromAmount(e.target.value)}
            placeholder="0.00"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            step="any"
            min="0"
          />
        </div>
        {getAvailableBalance() !== null && (
          <div className="mt-1 text-xs text-gray-500">
            Available: {cryptoService.formatCurrency(getAvailableBalance()!, fromCurrency)}
          </div>
        )}
      </div>

      {/* Swap Button */}
      <div className="flex justify-center mb-4">
        <button
          onClick={handleSwapCurrencies}
          className="p-2 rounded-full border border-gray-300 hover:bg-gray-50 transition-colors"
        >
          <ArrowUpDownIcon className="h-5 w-5 text-gray-600" />
        </button>
      </div>

      {/* To Currency */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          To
        </label>
        <div className="flex space-x-3">
          <select
            value={toCurrency}
            onChange={(e) => setToCurrency(e.target.value as keyof CryptoType)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={loadingSupportedCurrencies}
          >
            {supportedCurrencies.map((currency) => (
              <option key={currency.currency} value={currency.currency}>
                {currency.name} ({currency.symbol})
              </option>
            ))}
          </select>
          <div className="flex-1 px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-700">
            {currentQuote ? cryptoService.formatCurrency(currentQuote.to_amount, toCurrency) : '0.00'}
          </div>
        </div>
      </div>

      {/* Get Quote Button */}
      <button
        onClick={handleGetQuote}
        disabled={isSwapDisabled() || loadingQuote}
        className="w-full mb-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center"
      >
        {loadingQuote ? (
          <>
            <RefreshCcwIcon className="h-4 w-4 mr-2 animate-spin" />
            Getting Quote...
          </>
        ) : (
          'Get Quote'
        )}
      </button>

      {/* Quote Details */}
      {currentQuote && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium text-gray-900">Quote Details</h3>
            <div className="flex items-center text-sm text-gray-500">
              <ClockIcon className="h-4 w-4 mr-1" />
              {formatTimeRemaining(currentQuote.expires_at)}
            </div>
          </div>
          
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Exchange Rate:</span>
              <span className="font-medium">
                1 {cryptoService.getCurrencyName(fromCurrency)} = {currentQuote.exchange_rate} {cryptoService.getCurrencyName(toCurrency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Fee:</span>
              <span className="font-medium">
                {cryptoService.formatCurrency(currentQuote.fee_amount, toCurrency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">You'll receive:</span>
              <span className="font-medium text-green-600">
                {cryptoService.formatCurrency(currentQuote.to_amount, toCurrency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Estimated time:</span>
              <span className="font-medium">{currentQuote.estimated_completion}</span>
            </div>
          </div>
        </div>
      )}

      {/* User Notes */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Notes (Optional)
        </label>
        <textarea
          value={userNotes}
          onChange={(e) => setUserNotes(e.target.value)}
          placeholder="Add any notes about this swap..."
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          rows={3}
          maxLength={500}
        />
      </div>

      {/* Execute Swap Button */}
      {currentQuote && (
        <div className="space-y-3">
          {!showConfirmation ? (
            <button
              onClick={() => setShowConfirmation(true)}
              className="w-full px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 font-medium"
            >
              Review Swap
            </button>
          ) : (
            <div className="space-y-3">
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                <div className="flex items-start">
                  <AlertCircleIcon className="h-5 w-5 text-yellow-600 mr-2 mt-0.5" />
                  <div className="text-sm text-yellow-800">
                    <div className="font-medium">Confirm Swap</div>
                    <div>
                      You're about to swap {cryptoService.formatCurrency(currentQuote.from_amount, fromCurrency)} for {cryptoService.formatCurrency(currentQuote.to_amount, toCurrency)}. This action cannot be undone.
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="flex space-x-3">
                <button
                  onClick={() => setShowConfirmation(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExecuteSwap}
                  disabled={executingSwap}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {executingSwap ? (
                    <>
                      <RefreshCcwIcon className="h-4 w-4 mr-2 animate-spin" />
                      Executing...
                    </>
                  ) : (
                    'Confirm Swap'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};