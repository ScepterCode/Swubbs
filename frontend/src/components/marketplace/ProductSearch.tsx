import React, { useState, useCallback, useEffect } from 'react';
import { useMarketplaceStore } from '../../stores/marketplaceStore';
import { debounce } from 'lodash';

interface ProductSearchProps {
  placeholder?: string;
  onSearchChange?: (query: string) => void;
}

const ProductSearch: React.FC<ProductSearchProps> = ({
  placeholder = "Search products...",
  onSearchChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const { searchProducts, loadProducts, filters } = useMarketplaceStore();

  // Debounced search function
  const debouncedSearch = useCallback(
    debounce(async (query: string) => {
      if (query.trim()) {
        await searchProducts(query.trim());
      } else {
        // If search is cleared, reload all products
        await loadProducts({}, 1);
      }
      
      if (onSearchChange) {
        onSearchChange(query);
      }
    }, 300),
    [searchProducts, loadProducts, onSearchChange]
  );

  // Effect to handle search
  useEffect(() => {
    debouncedSearch(searchQuery);
    
    // Cleanup debounced function on unmount
    return () => {
      debouncedSearch.cancel();
    };
  }, [searchQuery, debouncedSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Cancel debounced search and execute immediately
    debouncedSearch.cancel();
    if (searchQuery.trim()) {
      searchProducts(searchQuery.trim());
    } else {
      loadProducts({}, 1);
    }
  };

  return (
    <div className="relative">
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative">
          {/* Search Icon */}
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg
              className="h-5 w-5 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

          {/* Search Input */}
          <input
            type="text"
            value={searchQuery}
            onChange={handleInputChange}
            placeholder={placeholder}
            className="block w-full pl-10 pr-10 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          />

          {/* Clear Button */}
          {searchQuery && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
              <button
                type="button"
                onClick={handleClearSearch}
                className="text-gray-400 hover:text-gray-600 focus:outline-none"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Search Results Info */}
      {filters.search && (
        <div className="mt-2 text-sm text-gray-600">
          Searching for: <span className="font-medium">"{filters.search}"</span>
        </div>
      )}
    </div>
  );
};

export default ProductSearch;