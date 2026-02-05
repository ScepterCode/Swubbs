import React, { useState, useEffect } from 'react';
import { Clock, Shield, CheckCircle, XCircle, AlertTriangle, Copy, Eye, EyeOff } from 'lucide-react';
import type { Escrow } from '../../types';
import { escrowService } from '../../services/escrowService';
import { useAuth } from '../../hooks/useAuth';

interface OrderTrackerProps {
  escrow: Escrow;
  onStatusChange?: (escrow: Escrow) => void;
}

export const OrderTracker: React.FC<OrderTrackerProps> = ({
  escrow,
  onStatusChange,
}) => {
  const [showPin, setShowPin] = useState(false);
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<string>('');
  
  const { userProfile } = useAuth();
  const isBuyer = userProfile?.id === escrow.buyerId;
  const isSeller = userProfile?.id === escrow.sellerId;

  // Calculate time remaining
  useEffect(() => {
    if (escrow.status !== 'locked' || !escrow.expiresAt) return;

    const updateTimeRemaining = () => {
      const now = new Date();
      const expiresAt = new Date(escrow.expiresAt);
      const diff = expiresAt.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeRemaining('Expired');
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

      if (days > 0) {
        setTimeRemaining(`${days}d ${hours}h remaining`);
      } else if (hours > 0) {
        setTimeRemaining(`${hours}h ${minutes}m remaining`);
      } else {
        setTimeRemaining(`${minutes}m remaining`);
      }
    };

    updateTimeRemaining();
    const interval = setInterval(updateTimeRemaining, 60000); // Update every minute

    return () => clearInterval(interval);
  }, [escrow.status, escrow.expiresAt]);

  const handleReleaseEscrow = async () => {
    if (!pin.trim()) {
      setError('Please enter the PIN');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await escrowService.releaseEscrow({
        escrowId: escrow.id,
        pin: pin.trim(),
      });

      if (response.success) {
        // Refresh escrow data
        const updatedEscrow = await escrowService.getEscrow(escrow.id);
        onStatusChange?.(updatedEscrow);
        setPin('');
      } else {
        setError('Failed to release escrow');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to release escrow');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDispute = async () => {
    const reason = prompt('Please provide a reason for the dispute:');
    if (!reason) return;

    try {
      const response = await escrowService.disputeEscrow(escrow.id, reason);
      if (response.success) {
        const updatedEscrow = await escrowService.getEscrow(escrow.id);
        onStatusChange?.(updatedEscrow);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispute escrow');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getStatusIcon = () => {
    switch (escrow.status) {
      case 'locked':
        return <Shield className="w-5 h-5 text-blue-500" />;
      case 'released':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'expired':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'disputed':
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
      default:
        return <Clock className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusColor = () => {
    switch (escrow.status) {
      case 'locked':
        return 'bg-blue-100 text-blue-800';
      case 'released':
        return 'bg-green-100 text-green-800';
      case 'expired':
        return 'bg-red-100 text-red-800';
      case 'disputed':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusMessage = () => {
    switch (escrow.status) {
      case 'locked':
        if (isBuyer) {
          return 'Your payment is secured in escrow. Once you receive the item, provide the PIN to the seller to release payment.';
        } else if (isSeller) {
          return 'Payment is secured in escrow. Once the buyer receives the item, they will provide you with the PIN to release payment.';
        }
        return 'Payment is secured in escrow pending delivery confirmation.';
      case 'released':
        return 'Payment has been released to the seller. Transaction completed successfully.';
      case 'expired':
        return 'Escrow has expired and payment has been returned to the buyer.';
      case 'disputed':
        return 'This transaction is under dispute. Admin review is required.';
      default:
        return 'Unknown status';
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          {getStatusIcon()}
          <div>
            <h3 className="font-semibold text-gray-900">
              Escrow #{escrow.id.slice(-8)}
            </h3>
            <p className="text-sm text-gray-500">
              Amount: ₦{escrow.amount.toFixed(2)}
            </p>
          </div>
        </div>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor()}`}>
          {escrow.status.charAt(0).toUpperCase() + escrow.status.slice(1)}
        </span>
      </div>

      {/* Status Message */}
      <div className="mb-4 p-4 bg-gray-50 rounded-lg">
        <p className="text-sm text-gray-700">{getStatusMessage()}</p>
      </div>

      {/* Time Remaining */}
      {escrow.status === 'locked' && timeRemaining && (
        <div className="mb-4 flex items-center space-x-2 text-sm">
          <Clock className="w-4 h-4 text-gray-500" />
          <span className="text-gray-600">
            {timeRemaining === 'Expired' ? (
              <span className="text-red-600 font-medium">Expired</span>
            ) : (
              <span>{timeRemaining}</span>
            )}
          </span>
        </div>
      )}

      {/* Transaction Details */}
      <div className="mb-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Transaction ID:</span>
          <div className="flex items-center space-x-2">
            <span className="font-mono text-gray-900">
              {escrow.transactionId.slice(-12)}
            </span>
            <button
              onClick={() => copyToClipboard(escrow.transactionId)}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <Copy className="w-3 h-3 text-gray-400" />
            </button>
          </div>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Created:</span>
          <span className="text-gray-900">
            {new Date(escrow.createdAt).toLocaleDateString()}
          </span>
        </div>
        {escrow.expiresAt && (
          <div className="flex justify-between">
            <span className="text-gray-500">Expires:</span>
            <span className="text-gray-900">
              {new Date(escrow.expiresAt).toLocaleDateString()}
            </span>
          </div>
        )}
      </div>

      {/* Actions */}
      {escrow.status === 'locked' && (
        <div className="space-y-4">
          {/* PIN Release (for sellers) */}
          {isSeller && (
            <div className="p-4 border border-blue-200 rounded-lg bg-blue-50">
              <h4 className="font-medium text-blue-900 mb-2">Release Payment</h4>
              <p className="text-sm text-blue-700 mb-3">
                Enter the PIN provided by the buyer to release the escrowed payment.
              </p>
              
              <div className="flex space-x-2">
                <div className="flex-1 relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Enter PIN"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    maxLength={8}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-2 top-2 p-1 hover:bg-gray-100 rounded"
                  >
                    {showPin ? (
                      <EyeOff className="w-4 h-4 text-gray-400" />
                    ) : (
                      <Eye className="w-4 h-4 text-gray-400" />
                    )}
                  </button>
                </div>
                <button
                  onClick={handleReleaseEscrow}
                  disabled={isLoading || !pin.trim()}
                  className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50 flex items-center space-x-2"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  <span>Release</span>
                </button>
              </div>
            </div>
          )}

          {/* Dispute Button */}
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-600">
              Having issues with this transaction?
            </p>
            <button
              onClick={handleDispute}
              className="px-4 py-2 text-yellow-700 bg-yellow-100 border border-yellow-300 rounded-md hover:bg-yellow-200 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              Dispute Transaction
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}
    </div>
  );
};