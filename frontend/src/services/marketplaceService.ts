import { supabase } from './supabase';
import { 
  Product, 
  ProductCreate, 
  ProductUpdate, 
  ProductFilter, 
  ProductListResponse, 
  PurchaseRequest, 
  PurchaseResponse 
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

class MarketplaceService {
  private async getAuthHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('No authentication token available');
    }
    
    return {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    };
  }

  async createProduct(productData: ProductCreate): Promise<Product> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/marketplace/products`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: productData.name,
          description: productData.description,
          price: productData.price,
          category: productData.category,
          sub_brand: productData.subBrand,
          image_urls: productData.imageUrls || [],
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to create product: ${response.statusText}`);
      }

      const data = await response.json();
      return this.transformProduct(data);
    } catch (error) {
      console.error('Error creating product:', error);
      throw error;
    }
  }

  async getProduct(productId: string): Promise<Product> {
    try {
      const response = await fetch(`${API_BASE_URL}/marketplace/products/${productId}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch product: ${response.statusText}`);
      }

      const data = await response.json();
      return this.transformProduct(data);
    } catch (error) {
      console.error('Error fetching product:', error);
      throw error;
    }
  }

  async updateProduct(productId: string, updateData: ProductUpdate): Promise<Product> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/marketplace/products/${productId}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          name: updateData.name,
          description: updateData.description,
          price: updateData.price,
          category: updateData.category,
          sub_brand: updateData.subBrand,
          image_urls: updateData.imageUrls,
          is_available: updateData.isAvailable,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to update product: ${response.statusText}`);
      }

      const data = await response.json();
      return this.transformProduct(data);
    } catch (error) {
      console.error('Error updating product:', error);
      throw error;
    }
  }

  async deleteProduct(productId: string): Promise<void> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/marketplace/products/${productId}`, {
        method: 'DELETE',
        headers,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to delete product: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
  }

  async listProducts(
    filters: ProductFilter = {},
    page: number = 1,
    pageSize: number = 20
  ): Promise<ProductListResponse> {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      });

      if (filters.category) params.append('category', filters.category);
      if (filters.subBrand) params.append('sub_brand', filters.subBrand);
      if (filters.search) params.append('search', filters.search);
      if (filters.minPrice !== undefined) params.append('min_price', filters.minPrice.toString());
      if (filters.maxPrice !== undefined) params.append('max_price', filters.maxPrice.toString());
      if (filters.sellerId) params.append('seller_id', filters.sellerId);
      if (filters.isAvailable !== undefined) params.append('is_available', filters.isAvailable.toString());

      const response = await fetch(`${API_BASE_URL}/marketplace/products?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch products: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        products: data.products.map((product: any) => this.transformProduct(product)),
        totalCount: data.total_count,
        page: data.page,
        pageSize: data.page_size,
        hasNext: data.has_next,
      };
    } catch (error) {
      console.error('Error listing products:', error);
      throw error;
    }
  }

  async searchProducts(query: string, page: number = 1, pageSize: number = 20): Promise<ProductListResponse> {
    try {
      const params = new URLSearchParams({
        q: query,
        page: page.toString(),
        page_size: pageSize.toString(),
      });

      const response = await fetch(`${API_BASE_URL}/marketplace/search?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`Failed to search products: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        products: data.products.map((product: any) => this.transformProduct(product)),
        totalCount: data.total_count,
        page: data.page,
        pageSize: data.page_size,
        hasNext: data.has_next,
      };
    } catch (error) {
      console.error('Error searching products:', error);
      throw error;
    }
  }

  async getCategories(): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/marketplace/categories`);

      if (!response.ok) {
        throw new Error(`Failed to fetch categories: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching categories:', error);
      throw error;
    }
  }

  async getSubBrands(category?: string): Promise<string[]> {
    try {
      const params = new URLSearchParams();
      if (category) params.append('category', category);

      const response = await fetch(`${API_BASE_URL}/marketplace/sub-brands?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch sub-brands: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching sub-brands:', error);
      throw error;
    }
  }

  async purchaseProduct(purchaseRequest: PurchaseRequest): Promise<PurchaseResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/marketplace/purchase`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          product_id: purchaseRequest.productId,
          use_escrow: purchaseRequest.useEscrow ?? true,
          buyer_notes: purchaseRequest.buyerNotes,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to purchase product: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        transactionId: data.transaction_id,
        escrowId: data.escrow_id,
        product: this.transformProduct(data.product),
        totalAmount: parseFloat(data.total_amount),
        status: data.status,
        message: data.message,
      };
    } catch (error) {
      console.error('Error purchasing product:', error);
      throw error;
    }
  }

  async uploadProductImage(file: File): Promise<string> {
    try {
      const headers = await this.getAuthHeaders();
      delete (headers as any)['Content-Type']; // Let browser set content-type for FormData

      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${API_BASE_URL}/marketplace/upload-image`, {
        method: 'POST',
        headers: {
          'Authorization': headers.Authorization,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to upload image: ${response.statusText}`);
      }

      const data = await response.json();
      return data.public_url;
    } catch (error) {
      console.error('Error uploading image:', error);
      throw error;
    }
  }

  async getMyProducts(page: number = 1, pageSize: number = 20): Promise<ProductListResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      });

      const response = await fetch(`${API_BASE_URL}/marketplace/my-products?${params.toString()}`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch my products: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        products: data.products.map((product: any) => this.transformProduct(product)),
        totalCount: data.total_count,
        page: data.page,
        pageSize: data.page_size,
        hasNext: data.has_next,
      };
    } catch (error) {
      console.error('Error fetching my products:', error);
      throw error;
    }
  }

  // Real-time product subscription
  subscribeToProductChanges(callback: (product: Product) => void) {
    const channel = supabase
      .channel('product-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'products',
        },
        (payload) => {
          if (payload.new) {
            callback(this.transformProduct(payload.new));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  private transformProduct(data: any): Product {
    return {
      id: data.id,
      sellerId: data.seller_id,
      name: data.name,
      description: data.description,
      price: parseFloat(data.price),
      category: data.category,
      subBrand: data.sub_brand,
      imageUrls: data.image_urls || [],
      isAvailable: data.is_available,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
}

export const marketplaceService = new MarketplaceService();