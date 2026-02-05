import React from 'react';

interface TransferResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: {
    success: boolean;
    message: string;
    transactionId?: string;
    recipientRegistered?: boolean;
    smsSent?: boolean;
  } | null;
  error?: string;
}

const TransferResultModal: React.FC<TransferResultModalProps> = ({
  isOpen,
  onClose,
  result,
  error,
}) => {
  if (!isOpen) return null;

  const isSuccess = result?.success && !error;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        <div className="text-center">
          {/* Success/Error Icon */}
          <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full mb-4">
            {isSuccess ? (
              <div className="bg-green-100 rounded-full p-3">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            ) : (
              <div className="bg-red-100 rounded-full p-3">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
            )}
          </div>

          {/* Title */}
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            {isSuccess ? 'Transfer Successful!' : 'Transfer Failed'}
          </h3>

          {/* Message */}
          <p className="text-gray-600 mb-4">
            {error || result?.message || 'An unexpected error occurred'}
          </p>

          {/* Success Details */}
          {isSuccess && result && (
            <div className="bg-gray-50 rounded-lg p-4 mb-4 text-left">
              {result.transactionId && (
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-gray-600">Transaction ID</span>
                  <span className="font-mono text-xs text-gray-900 bg-gray-200 px-2 py-1 rounded">
                    {result.transactionId.slice(0, 8)}...
                  </span>
                </div>
              )}
              
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-gray-600">Recipient Status</span>
                <span className={`text-sm font-medium ${
                  result.recipientRegistered ? 'text-green-600' : 'text-orange-600'
                }`}>
                  {result.recipientRegistered ? 'Registered User' : 'Invitation Sent'}
                </span>
              </div>

              {!result.recipientRegistered && (
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">SMS Invitation</span>
                  <span className={`text-sm font-medium ${
                    result.smsSent ? 'text-green-600' : 'text-orange-600'
                  }`}>
                    {result.smsSent ? 'Sent' : 'Pending'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Additional Info for Unregistered Recipients */}
          {isSuccess && result && !result.recipientRegistered && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <div className="flex items-start">
                <svg className="w-5 h-5 text-blue-600 mt-0.5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
                <div className="text-sm text-blue-800">
                  <p className="font-medium mb-1">Invitation Sent</p>
                  <p>
                    The recipient will receive an SMS with instructions to join Swubs and claim their tokens. 
                    Your tokens have been deducted and will be transferred once they register.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Close Button */}
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransferResultModal;