import React, { useEffect, useState } from 'react';
import { useMarketplaceStore } from '../../stores/marketplaceStore';

interface CategoryFilterProps {
  onFilterChange?: (filters: { category?: string; subBrand?: string }) => void;
}

const CategoryFilter: React.FC<CategoryFilterProps> = ({ onFilterChange }) => {
  const {
    categories,
    subBrands,
    filters,
    loadCategories,
    loadSubBrands,
    setFilters,
    clearFilters,
  } = useMarketplaceStore();

  const [selectedCategory, setSelectedCategory] = useState(filters.category || '');
  const [selectedSubBrand, setSelectedSubBrand] = useState(filters.subBrand || '');
  const [priceRange, setPriceRange] = useState({
    min: filters.minPrice?.toString() || '',
    max: filters.maxPrice?.toString() || '',
  });

  // Load categories on mount
  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  // Load sub-brands when category changes
  useEffect(() => {
    if (selectedCategory) {
      loadSubBrands(selectedCategory);
    } else {
      loadSubBrands();
    }
  }, [selectedCategory, loadSubBrands]);

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setSelectedSubBrand(''); // Reset sub-brand when category changes
    
    const newFilters = {
      ...filters,
      category: category || undefined,
      subBrand: undefined,
    };
    
    setFilters(newFilters);
    
    if (onFilterChange) {
      onFilterChange({ category: category || undefined, subBrand: undefined });
    }
  };

  const handleSubBrandChange = (subBrand: string) => {
    setSelectedSubBrand(subBrand);
    
    const newFilters = {
      ...filters,
      subBrand: subBrand || undefined,
    };
    
    setFilters(newFilters);
    
    if (onFilterChange) {
      onFilterChange({ category: selectedCategory || undefined, subBrand: subBrand || undefined });
    }
  };

  const handlePriceRangeChange = (field: 'min' | 'max', value: string) => {
    const newPriceRange = { ...priceRange, [field]: value };
    setPriceRange(newPriceRange);
    
    const minPrice = newPriceRange.min ? parseFloat(newPriceRange.min) : undefined;
    const maxPrice = newPriceRange.max ? parseFloat(newPriceRange.max) : undefined;
    
    // Only apply filter if the value is valid
    if (value === '' || !isNaN(parseFloat(value))) {
      const newFilters = {
        ...filters,
        minPrice,
        maxPrice,
      };
      
      setFilters(newFilters);
    }
  };

  const handleClearFilters = () => {
    setSelectedCategory('');
    setSelectedSubBrand('');
    setPriceRange({ min: '', max: '' });
    clearFilters();
    
    if (onFilterChange) {
      onFilterChange({});
    }
  };

  const hasActiveFilters = selectedCategory || selectedSubBrand || priceRange.min || priceRange.max;

  return (
    <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-gray-900">Filters</h3>
        {hasActiveFilters && (
          <button
            onClick={handleClearFilters}
            className="text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            Clear All
          </button>
        )}
      </div>

      <div className="space-y-4">
        {/* Category Filter */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Category
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">All Categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        {/* Sub-brand Filter */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Sub-brand
          </label>
          <select
            value={selectedSubBrand}
            onChange={(e) => handleSubBrandChange(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            disabled={!selectedCategory && subBrands.length === 0}
          >
            <option value="">All Sub-brands</option>
            {subBrands.map((subBrand) => (
              <option key={subBrand} value={subBrand}>
                {subBrand}
              </option>
            ))}
          </select>
        </div>

        {/* Price Range Filter */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Price Range (₦)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <input
                type="number"
                placeholder="Min"
                value={priceRange.min}
                onChange={(e) => handlePriceRangeChange('min', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                min="0"
                step="0.01"
              />
            </div>
            <div>
              <input
                type="number"
                placeholder="Max"
                value={priceRange.max}
                onChange={(e) => handlePriceRangeChange('max', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                min="0"
                step="0.01"
              />
            </div>
          </div>
        </div>

        {/* Availability Filter */}
        <div>
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={filters.isAvailable !== false}
              onChange={(e) => {
                const newFilters = {
                  ...filters,
                  isAvailable: e.target.checked ? true : undefined,
                };
                setFilters(newFilters);
              }}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="ml-2 text-sm text-gray-700">Show only available products</span>
          </label>
        </div>
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="flex flex-wrap gap-2">
            {selectedCategory && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {selectedCategory}
                <button
                  onClick={() => handleCategoryChange('')}
                  className="ml-1 text-blue-600 hover:text-blue-800"
                >
                  ×
                </button>
              </span>
            )}
            {selectedSubBrand && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                {selectedSubBrand}
                <button
                  onClick={() => handleSubBrandChange('')}
                  className="ml-1 text-green-600 hover:text-green-800"
                >
                  ×
                </button>
              </span>
            )}
            {(priceRange.min || priceRange.max) && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                ₦{priceRange.min || '0'} - ₦{priceRange.max || '∞'}
                <button
                  onClick={() => {
                    setPriceRange({ min: '', max: '' });
                    setFilters({ ...filters, minPrice: undefined, maxPrice: undefined });
                  }}
                  className="ml-1 text-purple-600 hover:text-purple-800"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryFilter;