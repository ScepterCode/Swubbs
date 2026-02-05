import React, { useEffect, useRef, useCallback } from 'react';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useAuthStore } from '../../stores/authStore';
import ProductCard from './ProductCard';
import { Product, PurchaseRequest } from '../../types';

interface ProductGridProps {
  showMyProducts?: boolean;
  onProductPurchase?: (product: Product) => void;
  onProductEdit?: (product: Product) => void;
  onProductDelete?: (product: Product) => void;
}

const ProductGrid: React.FC<ProductGridProps> = ({
  showMyProducts = false,
  onProductPurchase,
  onProductEdit,
  onProductDelete,
}) => {
  const {
    products,
    isLoading,
    error,
    hasNext,
    loadProducts,
    loadMoreProducts,
    loadMyProducts,
    purchaseProduct,
    clearError,
  } = useMarketplaceStore();

  const { user } = useAuthStore();
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadingRef = useRef<HTMLDivElement>(null);

  // Load products on mount
  useEffect(() => {
    if (showMyProducts) {
      loadMyProducts(1);
    } else {
      loadProducts({}, 1);
    }
  }, [showMyProducts, loadProducts, loadMyProducts]);

  // Infinite scroll implementation
  const lastProductElementRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (isLoading) return;
      if (observerRef.current) observerRef.current.disconnect();
      
      observerRef.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasNext) {
          loadMoreProducts();
        }
      });
      
      if (node) observerRef.current.observe(node);
    },
    [isLoading, hasNext, loadMoreProducts]
  );

  const handlePurchase = async (product: Product) => {
    try {
      if (onProductPurchase) {
        onProductPurchase(product);
      } else {
        // Default purchase behavior
        const purchaseRequest: PurchaseRequest = {
          productId: product.id,
          useEscrow: true,
        };
        
        await purchaseProduct(purchaseRequest);
        // You might want to show a success message here
      }
    } catch (error) {
      console.error('Purchase failed:', error);
      // Error is already handled in the store
    }
  };

  const handleEdit = (product: Product) => {
    if (onProductEdit) {
      onProductEdit(product);
    }
  };

  const handleDelete = (product: Product) => {
    if (onProductDelete) {
      onProductDelete(product);
    }
  };

  if (error) {
    return (
      <div className="text-center py-8">
        <div className="bg-red-50 border border-red-200 rounded-md p-4 max-w-md mx-auto">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Error loading products</h3>
              <p className="text-sm text-red-700 mt-1">{error}</p>
              <div className="mt-3">
                <button
                  onClick={() => {
                    clearError();
                    if (showMyProducts) {
                      loadMyProducts(1);
                    } else {
                      loadProducts({}, 1);
                    }
                  }}
                  className="text-sm bg-red-100 text-red-800 px-3 py-1 rounded-md hover:bg-red-200 transition-colors"
                >
                  Try Again
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isLoading && products.length === 0) {
    return (
      <div className="text-center py-12">
        <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900">
          {showMyProducts ? 'No products listed' : 'No products available'}
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          {showMyProducts 
            ? 'Start by creating your first product listing.' 
            : 'Check back later for new products.'
          }
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Products Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {products.map((product, index) => {
          const isOwner = showMyProducts || (user && product.sellerId === user.id);
          const isLastProduct = index === products.length - 1;
          
          return (
            <div
              key={product.id}
              ref={isLastProduct ? lastProductElementRef : null}
            >
              <ProductCard
                product={product}
                onPurchase={!isOwner ? handlePurchase : undefined}
                onEdit={isOwner ? handleEdit : undefined}
                onDelete={isOwner ? handleDelete : undefined}
                isOwner={isOwner}
                showActions={true}
              />
            </div>
          );
        })}
      </div>

      {/* Loading indicator */}
      {isLoading && (
        <div ref={loadingRef} className="flex justify-center py-8">
          <div className="flex items-center space-x-2">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
            <span className="text-gray-600">Loading products...</span>
          </div>
        </div>
      )}

      {/* End of results indicator */}
      {!isLoading && !hasNext && products.length > 0 && (
        <div className="text-center py-4">
          <p className="text-gray-500 text-sm">You've reached the end of the products</p>
        </div>
      )}
    </div>
  );
};

export default ProductGrid;