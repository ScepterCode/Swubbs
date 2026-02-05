import React, { useState } from 'react';
import { X, Shield, Clock, AlertTriangle } from 'lucide-react';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useAuthStore } from '../../stores/authStore';
import { Product, PurchaseRequest } from '../../types';

interface PurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product;
  onPurchaseComplete?: (response: any) => void;
}

export const PurchaseModal: React.FC<PurchaseModalProps> = ({
  isOpen,
  onClose,
  product,
  onPurchaseComplete,
}) => {
  const [useEscrow, setUseEscrow] = useState(true);
  const [buyerNotes, setBuyerNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const { purchaseProduct } = useMarketplaceStore();
  const { user } = useAuthStore();

  const handlePurchase = async () => {
    if (!user) {
      setError('Please log in to make a purchase');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const purchaseRequest: PurchaseRequest = {
        productId: product.id,
        useEscrow,
        buyerNotes: buyerNotes || undefined,
      };

      const response = await purchaseProduct(purchaseRequest);
      
      if (onPurchaseComplete) {
        onPurchaseComplete(response);
      }
      
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold">Purchase Item</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full"
            disabled={isLoading}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Product Info */}
        <div className="p-6 border-b">
          <div className="flex items-start space-x-4">
            {product.imageUrls && product.imageUrls.length > 0 && (
              <img
                src={product.imageUrls[0]}
                alt={product.name}
                className="w-16 h-16 object-cover rounded-lg"
              />
            )}
            <div className="flex-1">
              <h3 className="font-medium text-gray-900">{product.name}</h3>
              {product.description && (
                <p className="text-sm text-gray-600 mt-1">{product.description}</p>
              )}
              {product.category && (
                <p className="text-sm text-gray-500">Category: {product.category}</p>
              )}
              <p className="text-lg font-semibold text-green-600 mt-2">
                ₦{product.price.toFixed(2)}
              </p>
            </div>
          </div>
        </div>

        {/* Escrow Protection Option */}
        <div className="p-6 space-y-4">
          <div className="flex items-start space-x-3">
            <input
              type="checkbox"
              id="useEscrow"
              checked={useEscrow}
              onChange={(e) => setUseEscrow(e.target.checked)}
              className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <div className="flex-1">
              <label htmlFor="useEscrow" className="flex items-center space-x-2 cursor-pointer">
                <Shield className="w-5 h-5 text-green-500" />
                <span className="font-medium text-gray-900">Escrow Protection</span>
              </label>
              <p className="text-sm text-gray-600 mt-1">
                Your payment is held securely until you confirm receipt of the item.
                The seller will receive a PIN to release funds once you're satisfied.
              </p>
            </div>
          </div>

          {useEscrow && (
            <div className="ml-7 space-y-4 p-4 bg-blue-50 rounded-lg">
              <div className="flex items-start space-x-2">
                <Clock className="w-4 h-4 text-blue-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-blue-800">
                    72-Hour Protection Period
                  </p>
                  <p className="text-sm text-blue-700 mt-1">
                    If the seller doesn't provide the PIN within 72 hours, 
                    your funds will be automatically returned.
                  </p>
                </div>
              </div>

              {/* Buyer Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Purchase Notes (Optional)
                </label>
                <textarea
                  value={buyerNotes}
                  onChange={(e) => setBuyerNotes(e.target.value)}
                  placeholder="Add any special instructions or delivery details..."
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {!useEscrow && (
            <div className="ml-7 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start space-x-2">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-yellow-800">
                    No Purchase Protection
                  </p>
                  <p className="text-sm text-yellow-700 mt-1">
                    Payment will be sent directly to the seller. This option is not recommended
                    for purchases from unknown sellers.
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-6 border-t bg-gray-50">
          <div className="text-sm text-gray-600">
            Total: <span className="font-semibold text-gray-900">₦{product.price.toFixed(2)}</span>
          </div>
          <div className="flex space-x-3">
            <button
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handlePurchase}
              disabled={isLoading}
              className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 flex items-center space-x-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  {useEscrow && <Shield className="w-4 h-4" />}
                  <span>
                    {useEscrow ? 'Purchase with Escrow' : 'Purchase Now'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};