import React, { useState } from 'react';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { useEscrowStore } from '../../stores/escrowStore';
import ProductGrid from './ProductGrid';
import ProductSearch from './ProductSearch';
import CategoryFilter from './CategoryFilter';
import ProductForm from './ProductForm';
import { PurchaseModal } from '../escrow';
import { Product } from '../../types';

type ViewMode = 'browse' | 'my-products' | 'create-product' | 'edit-product';

const MarketplaceDashboard: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>('browse');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);

  const { deleteProduct } = useMarketplaceStore();

  const handleProductPurchase = (product: Product) => {
    setSelectedProduct(product);
    setShowPurchaseModal(true);
  };

  const handleProductEdit = (product: Product) => {
    setEditingProduct(product);
    setViewMode('edit-product');
  };

  const handleProductDelete = async (product: Product) => {
    if (window.confirm(`Are you sure you want to delete "${product.name}"?`)) {
      try {
        await deleteProduct(product.id);
      } catch (error) {
        console.error('Failed to delete product:', error);
      }
    }
  };

  const handleFormSubmit = (product: any) => {
    // Reset form state and go back to appropriate view
    setEditingProduct(null);
    setViewMode(viewMode === 'edit-product' ? 'my-products' : 'browse');
  };

  const handleFormCancel = () => {
    setEditingProduct(null);
    setViewMode(viewMode === 'edit-product' ? 'my-products' : 'browse');
  };

  const renderHeader = () => (
    <div className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          <div className="flex items-center space-x-8">
            <h1 className="text-2xl font-bold text-gray-900">Marketplace</h1>
            
            {/* Navigation Tabs */}
            <nav className="flex space-x-8">
              <button
                onClick={() => setViewMode('browse')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  viewMode === 'browse'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Browse Products
              </button>
              <button
                onClick={() => setViewMode('my-products')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  viewMode === 'my-products'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                My Products
              </button>
            </nav>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-3">
            {viewMode === 'my-products' && (
              <button
                onClick={() => setViewMode('create-product')}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Add Product
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (viewMode) {
      case 'create-product':
        return (
          <div className="max-w-2xl mx-auto">
            <ProductForm
              onSubmit={handleFormSubmit}
              onCancel={handleFormCancel}
            />
          </div>
        );

      case 'edit-product':
        return (
          <div className="max-w-2xl mx-auto">
            <ProductForm
              product={editingProduct}
              isEditing={true}
              onSubmit={handleFormSubmit}
              onCancel={handleFormCancel}
            />
          </div>
        );

      case 'my-products':
        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-medium text-gray-900">My Product Listings</h2>
            </div>
            <ProductGrid
              showMyProducts={true}
              onProductEdit={handleProductEdit}
              onProductDelete={handleProductDelete}
            />
          </div>
        );

      case 'browse':
      default:
        return (
          <div className="space-y-6">
            {/* Search and Filters */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              <div className="lg:col-span-3">
                <ProductSearch />
              </div>
              <div className="lg:col-span-1">
                <CategoryFilter />
              </div>
            </div>

            {/* Products Grid */}
            <ProductGrid onProductPurchase={handleProductPurchase} />
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {renderHeader()}
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderContent()}
      </main>

      {/* Purchase Modal */}
      {showPurchaseModal && selectedProduct && (
        <PurchaseModal
          product={selectedProduct}
          isOpen={showPurchaseModal}
          onClose={() => {
            setShowPurchaseModal(false);
            setSelectedProduct(null);
          }}
        />
      )}
    </div>
  );
};

export default MarketplaceDashboard;