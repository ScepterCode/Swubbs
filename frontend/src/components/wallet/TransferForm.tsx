import React, { useState } from 'react';
import { TransferFormData } from '../../types';
import TransferConfirmationModal from './TransferConfirmationModal';
import TransferResultModal from './TransferResultModal';

interface TransferFormProps {
  onTransfer: (data: TransferFormData) => Promise<{
    success: boolean;
    transactionId: string;
    message: string;
    recipientRegistered: boolean;
    smsSent: boolean;
  }>;
  isLoading: boolean;
  currentBalance: number;
}

const TransferForm: React.FC<TransferFormProps> = ({ 
  onTransfer, 
  isLoading, 
  currentBalance 
}) => {
  const [formData, setFormData] = useState<TransferFormData>({
    toPhone: '',
    amount: 0,
    description: '',
  });
  const [errors, setErrors] = useState<Partial<TransferFormData>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [transferResult, setTransferResult] = useState<{
    success: boolean;
    message: string;
    transactionId?: string;
    recipientRegistered?: boolean;
    smsSent?: boolean;
  } | null>(null);
  const [transferError, setTransferError] = useState<string>('');

  const validateForm = (): boolean => {
    const newErrors: Partial<TransferFormData> = {};

    // Validate phone number (Nigerian format)
    if (!formData.toPhone) {
      newErrors.toPhone = 'Phone number is required';
    } else if (!/^\+234\d{10}$/.test(formData.toPhone)) {
      newErrors.toPhone = 'Please enter a valid Nigerian phone number (+234xxxxxxxxxx)';
    }

    // Validate amount
    if (!formData.amount || formData.amount <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    } else if (formData.amount > currentBalance) {
      newErrors.amount = 'Insufficient balance';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;

    // Show confirmation modal
    setShowConfirmModal(true);
  };

  const handleConfirmTransfer = async () => {
    try {
      setTransferError('');
      const result = await onTransfer(formData);
      
      setTransferResult(result);
      setShowConfirmModal(false);
      setShowResultModal(true);
      
      // Reset form on success
      if (result.success) {
        setFormData({
          toPhone: '',
          amount: 0,
          description: '',
        });
        setErrors({});
      }
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : 'Transfer failed');
      setTransferResult(null);
      setShowConfirmModal(false);
      setShowResultModal(true);
    }
  };

  const handlePhoneChange = (value: string) => {
    // Auto-format phone number
    let formatted = value.replace(/\D/g, ''); // Remove non-digits
    
    if (formatted.startsWith('234')) {
      formatted = '+' + formatted;
    } else if (formatted.startsWith('0')) {
      formatted = '+234' + formatted.slice(1);
    } else if (formatted.length > 0 && !formatted.startsWith('+234')) {
      formatted = '+234' + formatted;
    }
    
    // Limit to correct length
    if (formatted.length > 14) {
      formatted = formatted.slice(0, 14);
    }
    
    setFormData(prev => ({ ...prev, toPhone: formatted }));
    
    // Clear error when user starts typing
    if (errors.toPhone) {
      setErrors(prev => ({ ...prev, toPhone: undefined }));
    }
  };

  const handleAmountChange = (value: string) => {
    const numValue = parseFloat(value) || 0;
    setFormData(prev => ({ ...prev, amount: numValue }));
    
    // Clear error when user starts typing
    if (errors.amount) {
      setErrors(prev => ({ ...prev, amount: undefined }));
    }
  };

  const formatBalance = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const closeModals = () => {
    setShowConfirmModal(false);
    setShowResultModal(false);
    setTransferResult(null);
    setTransferError('');
  };

  return (
    <>
      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Send Tokens</h3>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="toPhone" className="block text-sm font-medium text-gray-700 mb-1">
              Recipient Phone Number
            </label>
            <input
              type="tel"
              id="toPhone"
              value={formData.toPhone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="+234xxxxxxxxxx"
              className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                errors.toPhone ? 'border-red-300' : 'border-gray-300'
              }`}
              disabled={isLoading}
            />
            {errors.toPhone && (
              <p className="mt-1 text-sm text-red-600">{errors.toPhone}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              If the recipient isn't registered, they'll receive an SMS invitation
            </p>
          </div>

          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">
              Amount
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span className="text-gray-500 sm:text-sm">₦</span>
              </div>
              <input
                type="number"
                id="amount"
                value={formData.amount || ''}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0.00"
                min="0"
                step="0.01"
                className={`w-full pl-8 pr-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  errors.amount ? 'border-red-300' : 'border-gray-300'
                }`}
                disabled={isLoading}
              />
            </div>
            {errors.amount && (
              <p className="mt-1 text-sm text-red-600">{errors.amount}</p>
            )}
            <p className="mt-1 text-sm text-gray-500">
              Available balance: ₦{formatBalance(currentBalance)}
            </p>
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="What's this for?"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              disabled={isLoading}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || !formData.toPhone || !formData.amount}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? 'Processing...' : 'Send Tokens'}
          </button>
        </form>
      </div>

      {/* Confirmation Modal */}
      <TransferConfirmationModal
        isOpen={showConfirmModal}
        onClose={closeModals}
        onConfirm={handleConfirmTransfer}
        transferData={formData}
        isLoading={isLoading}
        currentBalance={currentBalance}
      />

      {/* Result Modal */}
      <TransferResultModal
        isOpen={showResultModal}
        onClose={closeModals}
        result={transferResult}
        error={transferError}
      />
    </>
  );
};

export default TransferForm;