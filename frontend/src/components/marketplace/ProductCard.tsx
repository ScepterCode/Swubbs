import React from 'react';
import { Product } from '../../types';

interface ProductCardProps {
  product: Product;
  onPurchase?: (product: Product) => void;
  onEdit?: (product: Product) => void;
  onDelete?: (product: Product) => void;
  showActions?: boolean;
  isOwner?: boolean;
}

const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onPurchase,
  onEdit,
  onDelete,
  showActions = true,
  isOwner = false,
}) => {
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(price);
  };

  const handlePurchase = () => {
    if (onPurchase && !isOwner && product.isAvailable) {
      onPurchase(product);
    }
  };

  const handleEdit = () => {
    if (onEdit && isOwner) {
      onEdit(product);
    }
  };

  const handleDelete = () => {
    if (onDelete && isOwner) {
      onDelete(product);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow duration-200">
      {/* Product Image */}
      <div className="relative h-48 bg-gray-200">
        {product.imageUrls && product.imageUrls.length > 0 ? (
          <img
            src={product.imageUrls[0]}
            alt={product.name}
            className="w-full h-full object-cover"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.src = '/placeholder-product.png';
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
        
        {/* Availability Badge */}
        <div className="absolute top-2 right-2">
          <span
            className={`px-2 py-1 text-xs font-medium rounded-full ${
              product.isAvailable
                ? 'bg-green-100 text-green-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {product.isAvailable ? 'Available' : 'Sold'}
          </span>
        </div>

        {/* Category Badge */}
        {product.category && (
          <div className="absolute top-2 left-2">
            <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
              {product.category}
            </span>
          </div>
        )}
      </div>

      {/* Product Details */}
      <div className="p-4">
        <div className="flex justify-between items-start mb-2">
          <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">
            {product.name}
          </h3>
          <span className="text-lg font-bold text-green-600 ml-2">
            {formatPrice(product.price)}
          </span>
        </div>

        {product.description && (
          <p className="text-gray-600 text-sm mb-3 line-clamp-2">
            {product.description}
          </p>
        )}

        {/* Sub-brand */}
        {product.subBrand && (
          <div className="mb-3">
            <span className="inline-block px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded">
              {product.subBrand}
            </span>
          </div>
        )}

        {/* Actions */}
        {showActions && (
          <div className="flex gap-2">
            {isOwner ? (
              <>
                <button
                  onClick={handleEdit}
                  className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors text-sm font-medium"
                >
                  Edit
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700 transition-colors text-sm font-medium"
                >
                  Delete
                </button>
              </>
            ) : (
              <button
                onClick={handlePurchase}
                disabled={!product.isAvailable}
                className={`w-full py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                  product.isAvailable
                    ? 'bg-green-600 text-white hover:bg-green-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                {product.isAvailable ? 'Buy Now' : 'Sold Out'}
              </button>
            )}
          </div>
        )}

        {/* Timestamp */}
        <div className="mt-3 text-xs text-gray-500">
          Listed {new Date(product.createdAt).toLocaleDateString()}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;