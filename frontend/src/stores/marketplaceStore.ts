import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { MarketplaceState, Product, ProductFilter, PurchaseRequest, PurchaseResponse } from '../types';
import { marketplaceService } from '../services/marketplaceService';

interface MarketplaceActions {
  // Product listing actions
  loadProducts: (filters?: ProductFilter, page?: number) => Promise<void>;
  loadMoreProducts: () => Promise<void>;
  searchProducts: (query: string) => Promise<void>;
  clearProducts: () => void;
  
  // Product management actions
  createProduct: (productData: any) => Promise<Product>;
  updateProduct: (productId: string, updateData: any) => Promise<Product>;
  deleteProduct: (productId: string) => Promise<void>;
  
  // Category and filter actions
  loadCategories: () => Promise<void>;
  loadSubBrands: (category?: string) => Promise<void>;
  setFilters: (filters: Partial<ProductFilter>) => void;
  clearFilters: () => void;
  
  // Purchase actions
  purchaseProduct: (purchaseRequest: PurchaseRequest) => Promise<PurchaseResponse>;
  
  // Image upload
  uploadImage: (file: File) => Promise<string>;
  
  // My products
  loadMyProducts: (page?: number) => Promise<void>;
  
  // Error handling
  setError: (error: string | null) => void;
  clearError: () => void;
  
  // Loading states
  setLoading: (loading: boolean) => void;
}

type MarketplaceStore = MarketplaceState & MarketplaceActions;

const initialState: MarketplaceState = {
  products: [],
  categories: [],
  subBrands: [],
  isLoading: false,
  error: null,
  currentPage: 1,
  totalCount: 0,
  hasNext: false,
  filters: {},
};

export const useMarketplaceStore = create<MarketplaceStore>()(
  devtools(
    (set, get) => ({
      ...initialState,

      loadProducts: async (filters = {}, page = 1) => {
        try {
          set({ isLoading: true, error: null });
          
          const response = await marketplaceService.listProducts(filters, page, 20);
          
          set({
            products: page === 1 ? response.products : [...get().products, ...response.products],
            totalCount: response.totalCount,
            currentPage: page,
            hasNext: response.hasNext,
            filters,
            isLoading: false,
          });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to load products',
            isLoading: false,
          });
        }
      },

      loadMoreProducts: async () => {
        const { currentPage, hasNext, filters, isLoading } = get();
        
        if (!hasNext || isLoading) return;
        
        await get().loadProducts(filters, currentPage + 1);
      },

      searchProducts: async (query: string) => {
        try {
          set({ isLoading: true, error: null });
          
          const response = await marketplaceService.searchProducts(query, 1, 20);
          
          set({
            products: response.products,
            totalCount: response.totalCount,
            currentPage: 1,
            hasNext: response.hasNext,
            filters: { search: query },
            isLoading: false,
          });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to search products',
            isLoading: false,
          });
        }
      },

      clearProducts: () => {
        set({
          products: [],
          currentPage: 1,
          totalCount: 0,
          hasNext: false,
        });
      },

      createProduct: async (productData: any) => {
        try {
          set({ isLoading: true, error: null });
          
          const product = await marketplaceService.createProduct(productData);
          
          // Add to the beginning of the products list
          set(state => ({
            products: [product, ...state.products],
            isLoading: false,
          }));
          
          return product;
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to create product',
            isLoading: false,
          });
          throw error;
        }
      },

      updateProduct: async (productId: string, updateData: any) => {
        try {
          set({ isLoading: true, error: null });
          
          const updatedProduct = await marketplaceService.updateProduct(productId, updateData);
          
          // Update the product in the list
          set(state => ({
            products: state.products.map(p => p.id === productId ? updatedProduct : p),
            isLoading: false,
          }));
          
          return updatedProduct;
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to update product',
            isLoading: false,
          });
          throw error;
        }
      },

      deleteProduct: async (productId: string) => {
        try {
          set({ isLoading: true, error: null });
          
          await marketplaceService.deleteProduct(productId);
          
          // Remove the product from the list
          set(state => ({
            products: state.products.filter(p => p.id !== productId),
            isLoading: false,
          }));
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to delete product',
            isLoading: false,
          });
          throw error;
        }
      },

      loadCategories: async () => {
        try {
          const categories = await marketplaceService.getCategories();
          set({ categories });
        } catch (error) {
          console.error('Failed to load categories:', error);
        }
      },

      loadSubBrands: async (category?: string) => {
        try {
          const subBrands = await marketplaceService.getSubBrands(category);
          set({ subBrands });
        } catch (error) {
          console.error('Failed to load sub-brands:', error);
        }
      },

      setFilters: (newFilters: Partial<ProductFilter>) => {
        const currentFilters = get().filters;
        const updatedFilters = { ...currentFilters, ...newFilters };
        
        set({ filters: updatedFilters });
        
        // Reload products with new filters
        get().loadProducts(updatedFilters, 1);
      },

      clearFilters: () => {
        set({ filters: {} });
        get().loadProducts({}, 1);
      },

      purchaseProduct: async (purchaseRequest: PurchaseRequest) => {
        try {
          set({ isLoading: true, error: null });
          
          const response = await marketplaceService.purchaseProduct(purchaseRequest);
          
          // Update the product availability in the list
          set(state => ({
            products: state.products.map(p => 
              p.id === purchaseRequest.productId 
                ? { ...p, isAvailable: false }
                : p
            ),
            isLoading: false,
          }));
          
          return response;
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to purchase product',
            isLoading: false,
          });
          throw error;
        }
      },

      uploadImage: async (file: File) => {
        try {
          return await marketplaceService.uploadProductImage(file);
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to upload image',
          });
          throw error;
        }
      },

      loadMyProducts: async (page = 1) => {
        try {
          set({ isLoading: true, error: null });
          
          const response = await marketplaceService.getMyProducts(page, 20);
          
          set({
            products: page === 1 ? response.products : [...get().products, ...response.products],
            totalCount: response.totalCount,
            currentPage: page,
            hasNext: response.hasNext,
            isLoading: false,
          });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Failed to load my products',
            isLoading: false,
          });
        }
      },

      setError: (error: string | null) => {
        set({ error });
      },

      clearError: () => {
        set({ error: null });
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },
    }),
    {
      name: 'marketplace-store',
    }
  )
);