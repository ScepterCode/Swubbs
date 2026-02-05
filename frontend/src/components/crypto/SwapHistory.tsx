import React, { useEffect, useState } from 'react';
import { 
  ClockIcon, 
  CheckCircleIcon, 
  XCircleIcon, 
  RefreshCcwIcon,
  FilterIcon,
  EyeIcon,
  XIcon
} from 'lucide-react';
import { useCryptoStore } from '../../stores/cryptoStore';
import { CryptoType, SwapStatus, cryptoService } from '../../services/cryptoService';

export const SwapHistory: React.FC = () => {
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<keyof SwapStatus | ''>('');
  const [filterFromCurrency, setFilterFromCurrency] = useState<keyof CryptoType | ''>('');
  const [filterToCurrency, setFilterToCurrency] = useState<keyof CryptoType | ''>('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const {
    swapHistory,
    swapHistoryTotal,
    loadingHistory,
    historyPage,
    supportedCurrencies,
    selectedSwap,
    loadingSwapDetails,
    showSwapDetailsModal,
    loadSwapHistory,
    loadSwapDetails,
    setShowSwapDetailsModal,
    setHistoryFilters,
    cancelSwap,
  } = useCryptoStore();

  useEffect(() => {
    loadSwapHistory();
  }, [loadSwapHistory]);

  const handleApplyFilters = () => {
    const filters: any = {};
    if (filterStatus) filters.status = filterStatus;
    if (filterFromCurrency) filters.from_currency = filterFromCurrency;
    if (filterToCurrency) filters.to_currency = filterToCurrency;
    if (filterDateFrom) filters.date_from = filterDateFrom;
    if (filterDateTo) filters.date_to = filterDateTo;
    
    setHistoryFilters(filters);
    setShowFilters(false);
  };

  const handleClearFilters = () => {
    setFilterStatus('');
    setFilterFromCurrency('');
    setFilterToCurrency('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setHistoryFilters({});
  };

  const handleViewDetails = (swapId: string) => {
    loadSwapDetails(swapId);
    setShowSwapDetailsModal(true);
  };

  const handleCancelSwap = async (swapId: string) => {
    if (confirm('Are you sure you want to cancel this swap?')) {
      await cancelSwap(swapId);
    }
  };

  const getStatusIcon = (status: keyof SwapStatus) => {
    switch (status) {
      case SwapStatus.COMPLETED:
        return <CheckCircleIcon className="h-5 w-5 text-green-600" />;
      case SwapStatus.FAILED:
      case SwapStatus.CANCELLED:
        return <XCircleIcon className="h-5 w-5 text-red-600" />;
      case SwapStatus.PROCESSING:
        return <RefreshCcwIcon className="h-5 w-5 text-blue-600 animate-spin" />;
      default:
        return <ClockIcon className="h-5 w-5 text-yellow-600" />;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const canCancelSwap = (status: keyof SwapStatus) => {
    return status === SwapStatus.PENDING || status === SwapStatus.PROCESSING;
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border">
      {/* Header */}
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Swap History</h2>
            <p className="text-sm text-gray-500 mt-1">
              {swapHistoryTotal} total swaps
            </p>
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center px-3 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50"
          >
            <FilterIcon className="h-4 w-4 mr-2" />
            Filters
          </button>
        </div>

        {/* Filters */}
        {showFilters && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as keyof SwapStatus)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Statuses</option>
                  <option value={SwapStatus.PENDING}>Pending</option>
                  <option value={SwapStatus.PROCESSING}>Processing</option>
                  <option value={SwapStatus.COMPLETED}>Completed</option>
                  <option value={SwapStatus.FAILED}>Failed</option>
                  <option value={SwapStatus.CANCELLED}>Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  From Currency
                </label>
                <select
                  value={filterFromCurrency}
                  onChange={(e) => setFilterFromCurrency(e.target.value as keyof CryptoType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Currencies</option>
                  {supportedCurrencies.map((currency) => (
                    <option key={currency.currency} value={currency.currency}>
                      {currency.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To Currency
                </label>
                <select
                  value={filterToCurrency}
                  onChange={(e) => setFilterToCurrency(e.target.value as keyof CryptoType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Currencies</option>
                  {supportedCurrencies.map((currency) => (
                    <option key={currency.currency} value={currency.currency}>
                      {currency.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-4">
              <button
                onClick={handleClearFilters}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                Clear
              </button>
              <button
                onClick={handleApplyFilters}
                className="px-4 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
              >
                Apply Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Swap List */}
      <div className="divide-y divide-gray-200">
        {loadingHistory ? (
          <div className="p-8 text-center">
            <RefreshCcwIcon className="h-8 w-8 text-gray-400 animate-spin mx-auto mb-4" />
            <p className="text-gray-500">Loading swap history...</p>
          </div>
        ) : swapHistory.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-500">No swaps found</p>
          </div>
        ) : (
          swapHistory.map((swap) => (
            <div key={swap.id} className="p-6 hover:bg-gray-50">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  {getStatusIcon(swap.status)}
                  <div>
                    <div className="font-medium text-gray-900">
                      {cryptoService.formatCurrency(swap.from_amount, swap.from_currency)} → {cryptoService.formatCurrency(swap.to_amount, swap.to_currency)}
                    </div>
                    <div className="text-sm text-gray-500">
                      {formatDate(swap.created_at)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${cryptoService.getStatusColor(swap.status)}`}>
                    {cryptoService.getStatusText(swap.status)}
                  </span>
                  
                  <button
                    onClick={() => handleViewDetails(swap.id)}
                    className="p-2 text-gray-400 hover:text-gray-600"
                    title="View details"
                  >
                    <EyeIcon className="h-4 w-4" />
                  </button>

                  {canCancelSwap(swap.status) && (
                    <button
                      onClick={() => handleCancelSwap(swap.id)}
                      className="p-2 text-red-400 hover:text-red-600"
                      title="Cancel swap"
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {swap.error_message && (
                <div className="mt-2 text-sm text-red-600">
                  Error: {swap.error_message}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Swap Details Modal */}
      {showSwapDetailsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Swap Details</h3>
                <button
                  onClick={() => setShowSwapDetailsModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XIcon className="h-6 w-6" />
                </button>
              </div>

              {loadingSwapDetails ? (
                <div className="text-center py-8">
                  <RefreshCcwIcon className="h-8 w-8 text-gray-400 animate-spin mx-auto mb-4" />
                  <p className="text-gray-500">Loading details...</p>
                </div>
              ) : selectedSwap ? (
                <div className="space-y-4">
                  <div className="flex items-center space-x-3">
                    {getStatusIcon(selectedSwap.status)}
                    <span className={`px-2 py-1 text-sm font-medium rounded-full ${cryptoService.getStatusColor(selectedSwap.status)}`}>
                      {cryptoService.getStatusText(selectedSwap.status)}
                    </span>
                  </div>

                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">From:</span>
                      <span className="font-medium">
                        {cryptoService.formatCurrency(selectedSwap.from_amount, selectedSwap.from_currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">To:</span>
                      <span className="font-medium">
                        {cryptoService.formatCurrency(selectedSwap.to_amount, selectedSwap.to_currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Exchange Rate:</span>
                      <span className="font-medium">{selectedSwap.exchange_rate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Fee:</span>
                      <span className="font-medium">
                        {cryptoService.formatCurrency(selectedSwap.fee_amount, selectedSwap.to_currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Provider:</span>
                      <span className="font-medium capitalize">{selectedSwap.provider}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Created:</span>
                      <span className="font-medium">{formatDate(selectedSwap.created_at)}</span>
                    </div>
                    {selectedSwap.completed_at && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Completed:</span>
                        <span className="font-medium">{formatDate(selectedSwap.completed_at)}</span>
                      </div>
                    )}
                    {selectedSwap.external_id && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">External ID:</span>
                        <span className="font-medium font-mono text-xs">{selectedSwap.external_id}</span>
                      </div>
                    )}
                  </div>

                  {selectedSwap.metadata?.user_notes && (
                    <div>
                      <div className="text-sm font-medium text-gray-700 mb-1">Notes:</div>
                      <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded-md">
                        {selectedSwap.metadata.user_notes}
                      </div>
                    </div>
                  )}

                  {selectedSwap.error_message && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-md">
                      <div className="text-sm font-medium text-red-800 mb-1">Error:</div>
                      <div className="text-sm text-red-700">{selectedSwap.error_message}</div>
                    </div>
                  )}

                  {canCancelSwap(selectedSwap.status) && (
                    <button
                      onClick={() => {
                        handleCancelSwap(selectedSwap.id);
                        setShowSwapDetailsModal(false);
                      }}
                      className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                    >
                      Cancel Swap
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-500">Swap details not found</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};