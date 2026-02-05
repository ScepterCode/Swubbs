import React, { useState, useEffect } from 'react';
import { 
  ArrowRightLeftIcon, 
  HistoryIcon, 
  TrendingUpIcon,
  RefreshCcwIcon,
  DollarSignIcon
} from 'lucide-react';
import { CryptoSwapInterface } from './CryptoSwapInterface';
import { SwapHistory } from './SwapHistory';
import { ExchangeRatesCard } from './ExchangeRatesCard';
import { useCryptoStore } from '../../stores/cryptoStore';
import { useWalletStore } from '../../stores/walletStore';

type TabType = 'swap' | 'history' | 'rates';

export const CryptoDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('swap');
  
  const { 
    swapHistory, 
    loadSwapHistory,
    loadExchangeRates,
    loadSupportedCurrencies 
  } = useCryptoStore();
  
  const { loadBalance } = useWalletStore();

  useEffect(() => {
    // Initialize crypto data
    loadSupportedCurrencies();
    loadExchangeRates();
    loadSwapHistory(1);
  }, [loadSupportedCurrencies, loadExchangeRates, loadSwapHistory]);

  const handleSwapComplete = () => {
    // Refresh wallet balance and swap history after successful swap
    loadBalance();
    loadSwapHistory(1);
  };

  const getRecentSwapsCount = () => {
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);
    
    return swapHistory.filter(swap => 
      new Date(swap.created_at) > oneDayAgo
    ).length;
  };

  const getCompletedSwapsCount = () => {
    return swapHistory.filter(swap => swap.status === 'completed').length;
  };

  const tabs = [
    {
      id: 'swap' as TabType,
      name: 'Swap',
      icon: ArrowRightLeftIcon,
      description: 'Exchange cryptocurrencies'
    },
    {
      id: 'history' as TabType,
      name: 'History',
      icon: HistoryIcon,
      description: 'View swap history'
    },
    {
      id: 'rates' as TabType,
      name: 'Rates',
      icon: TrendingUpIcon,
      description: 'Current exchange rates'
    }
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Crypto Exchange</h1>
        <p className="text-gray-600">
          Swap between cryptocurrencies and Swubs tokens
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border p-4">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <ArrowRightLeftIcon className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <div className="text-2xl font-bold text-gray-900">{swapHistory.length}</div>
              <div className="text-sm text-gray-600">Total Swaps</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-4">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <DollarSignIcon className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <div className="text-2xl font-bold text-gray-900">{getCompletedSwapsCount()}</div>
              <div className="text-sm text-gray-600">Completed</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-4">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <TrendingUpIcon className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <div className="text-2xl font-bold text-gray-900">{getRecentSwapsCount()}</div>
              <div className="text-sm text-gray-600">Last 24h</div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="h-5 w-5 mr-2" />
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === 'swap' && (
            <div>
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-1">
                  Cryptocurrency Swap
                </h2>
                <p className="text-sm text-gray-600">
                  Exchange between different cryptocurrencies and Swubs tokens with real-time rates
                </p>
              </div>
              <CryptoSwapInterface onSwapComplete={handleSwapComplete} />
            </div>
          )}

          {activeTab === 'history' && (
            <div>
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-1">
                  Swap History
                </h2>
                <p className="text-sm text-gray-600">
                  View and manage your cryptocurrency swap transactions
                </p>
              </div>
              <SwapHistory />
            </div>
          )}

          {activeTab === 'rates' && (
            <div>
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-1">
                  Exchange Rates
                </h2>
                <p className="text-sm text-gray-600">
                  Current exchange rates for all supported cryptocurrencies
                </p>
              </div>
              <ExchangeRatesCard />
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-6 border">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={() => setActiveTab('swap')}
            className="flex items-center p-4 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="p-2 bg-blue-100 rounded-lg mr-4">
              <ArrowRightLeftIcon className="h-6 w-6 text-blue-600" />
            </div>
            <div className="text-left">
              <div className="font-medium text-gray-900">Start New Swap</div>
              <div className="text-sm text-gray-600">Exchange cryptocurrencies instantly</div>
            </div>
          </button>

          <button
            onClick={() => {
              loadExchangeRates(undefined, true);
              setActiveTab('rates');
            }}
            className="flex items-center p-4 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="p-2 bg-green-100 rounded-lg mr-4">
              <RefreshCcwIcon className="h-6 w-6 text-green-600" />
            </div>
            <div className="text-left">
              <div className="font-medium text-gray-900">Refresh Rates</div>
              <div className="text-sm text-gray-600">Get latest exchange rates</div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};