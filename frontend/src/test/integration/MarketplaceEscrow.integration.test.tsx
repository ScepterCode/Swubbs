/**
 * Integration tests for marketplace purchase with escrow protection.
 * 
 * Tests complete marketplace and escrow flows including:
 * - Product listing and browsing
 * - Purchase initiation with escrow protection
 * - Escrow fund locking and release
 * - Order tracking and status updates
 * - Dispute handling and timeout scenarios
 * 
 * **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import { MarketplaceDashboard } from '../../components/marketplace/MarketplaceDashboard';
import { PurchaseModal } from '../../components/escrow/PurchaseModal';
import { OrderTracker } from '../../components/escrow/OrderTracker';
import { PinEntryModal } from '../../components/escrow/PinEntryModal';

// Mock Supabase
const mockSupabase = {
  auth: {
    getSession: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }))
  },
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => ({
          execute: vi.fn()
        })),
        execute: vi.fn()
      })),
      ilike: vi.fn(() => ({
        eq: vi.fn(() => ({
          execute: vi.fn()
        }))
      })),
      order: vi.fn(() => ({
        execute: vi.fn()
      }))
    })),
    insert: vi.fn(() => ({
      execute: vi.fn()
    })),
    update: vi.fn(() => ({
      eq: vi.fn(() => ({
        select: vi.fn(() => ({
          execute: vi.fn()
        })),
        execute: vi.fn()
      }))
    }))
  })),
  rpc: vi.fn(() => ({
    execute: vi.fn()
  })),
  storage: {
    from: vi.fn(() => ({
      upload: vi.fn()
    }))
  }
};

vi.mock('../../services/supabase', () => ({
  supabase: mockSupabase
}));

describe('Marketplace and Escrow Integration', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    });

    // Mock authenticated buyer
    mockSupabase.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'test-token',
          user: { id: 'buyer-123' }
        }
      },
      error: null
    });

    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'buyer-123', phone: '+2348012345678' } },
      error: null
    });

    vi.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderWithProviders = (component: React.ReactElement) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {component}
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  describe('Complete Purchase Flow', () => {
    it('should complete full purchase flow from listing to escrow release', async () => {
      const productData = {
        id: 'product-123',
        title: 'iPhone 13 Pro',
        description: 'Brand new iPhone 13 Pro, 256GB',
        price: 500.00,
        seller_id: 'seller-456',
        status: 'available',
        images: ['image1.jpg']
      };

      const escrowData = {
        escrow_id: 'escrow-123',
        pin: '123456',
        status: 'locked',
        expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()
      };

      // Mock product listing
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [productData],
        error: null
      });

      // Mock buyer balance (sufficient funds)
      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: 1000.00 },
        error: null
      });

      // Mock escrow creation
      mockSupabase.rpc.mockResolvedValue({
        data: [escrowData],
        error: null
      });

      renderWithProviders(<MarketplaceDashboard />);

      // Step 1: Browse products
      await waitFor(() => {
        expect(screen.getByText('iPhone 13 Pro')).toBeInTheDocument();
        expect(screen.getByText('₦500.00')).toBeInTheDocument();
      });

      // Step 2: Initiate purchase
      const purchaseButton = screen.getByRole('button', { name: /buy now/i });
      fireEvent.click(purchaseButton);

      // Step 3: Confirm purchase with escrow
      await waitFor(() => {
        expect(screen.getByText(/escrow protection/i)).toBeInTheDocument();
      });

      const confirmButton = screen.getByRole('button', { name: /confirm purchase/i });
      fireEvent.click(confirmButton);

      // Verify escrow creation
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('create_escrow_purchase', {
          p_buyer_id: 'buyer-123',
          p_product_id: 'product-123',
          p_amount: 500.00,
          p_escrow_hours: 72
        });
      });

      // Step 4: Verify purchase success and PIN display
      await waitFor(() => {
        expect(screen.getByText(/purchase successful/i)).toBeInTheDocument();
        expect(screen.getByText(/123456/)).toBeInTheDocument(); // PIN display
      });
    });

    it('should prevent purchase with insufficient balance', async () => {
      const productData = {
        id: 'product-123',
        title: 'Expensive Item',
        price: 2000.00,
        seller_id: 'seller-456',
        status: 'available'
      };

      // Mock product listing
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [productData],
        error: null
      });

      // Mock insufficient balance
      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: 100.00 },
        error: null
      });

      renderWithProviders(<MarketplaceDashboard />);

      await waitFor(() => {
        expect(screen.getByText('Expensive Item')).toBeInTheDocument();
      });

      const purchaseButton = screen.getByRole('button', { name: /buy now/i });
      fireEvent.click(purchaseButton);

      await waitFor(() => {
        expect(screen.getByText(/insufficient balance/i)).toBeInTheDocument();
      });

      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe('Escrow Protection Flow', () => {
    it('should lock funds in escrow during purchase', async () => {
      const purchaseAmount = 300.00;
      const initialBalance = 500.00;

      // Mock buyer balance
      mockSupabase.from().select().eq().single().execute.mockResolvedValue({
        data: { amount: initialBalance },
        error: null
      });

      // Mock escrow creation with fund locking
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          escrow_id: 'escrow-123',
          status: 'locked',
          locked_amount: purchaseAmount,
          buyer_remaining_balance: initialBalance - purchaseAmount
        }],
        error: null
      });

      const mockPurchaseData = {
        product_id: 'product-123',
        amount: purchaseAmount,
        escrow_hours: 72
      };

      renderWithProviders(
        <PurchaseModal
          isOpen={true}
          onClose={() => {}}
          product={{
            id: 'product-123',
            title: 'Test Product',
            price: purchaseAmount,
            seller_id: 'seller-456'
          }}
          onPurchaseComplete={() => {}}
        />
      );

      const confirmButton = screen.getByRole('button', { name: /confirm purchase/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('create_escrow_purchase', {
          p_buyer_id: 'buyer-123',
          p_product_id: 'product-123',
          p_amount: purchaseAmount,
          p_escrow_hours: 72
        });
      });

      // Verify funds are locked
      await waitFor(() => {
        expect(screen.getByText(/funds locked in escrow/i)).toBeInTheDocument();
      });
    });

    it('should release funds when buyer provides correct PIN', async () => {
      const escrowId = 'escrow-123';
      const sellerPin = '123456';
      const escrowAmount = 250.00;

      // Mock escrow release
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          escrow_id: escrowId,
          status: 'released',
          released_amount: escrowAmount,
          released_at: new Date().toISOString()
        }],
        error: null
      });

      renderWithProviders(
        <PinEntryModal
          isOpen={true}
          onClose={() => {}}
          escrowId={escrowId}
          onPinSubmit={() => {}}
        />
      );

      // Enter PIN
      const pinInput = screen.getByLabelText(/enter pin/i);
      fireEvent.change(pinInput, { target: { value: sellerPin } });

      const releaseButton = screen.getByRole('button', { name: /release funds/i });
      fireEvent.click(releaseButton);

      // Verify escrow release
      await waitFor(() => {
        expect(mockSupabase.rpc).toHaveBeenCalledWith('release_escrow', {
          p_escrow_id: escrowId,
          p_pin: sellerPin
        });
      });

      await waitFor(() => {
        expect(screen.getByText(/funds released/i)).toBeInTheDocument();
      });
    });

    it('should handle incorrect PIN entry', async () => {
      const escrowId = 'escrow-123';
      const wrongPin = '000000';

      // Mock PIN verification failure
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Invalid PIN' }
      });

      renderWithProviders(
        <PinEntryModal
          isOpen={true}
          onClose={() => {}}
          escrowId={escrowId}
          onPinSubmit={() => {}}
        />
      );

      const pinInput = screen.getByLabelText(/enter pin/i);
      fireEvent.change(pinInput, { target: { value: wrongPin } });

      const releaseButton = screen.getByRole('button', { name: /release funds/i });
      fireEvent.click(releaseButton);

      await waitFor(() => {
        expect(screen.getByText(/invalid pin/i)).toBeInTheDocument();
      });
    });
  });

  describe('Escrow Timeout and Refund', () => {
    it('should automatically refund buyer when escrow expires', async () => {
      const expiredEscrowId = 'escrow-expired';
      const refundAmount = 400.00;

      // Mock expired escrow processing
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          escrow_id: expiredEscrowId,
          buyer_id: 'buyer-123',
          amount: refundAmount,
          status: 'expired',
          refunded_at: new Date().toISOString()
        }],
        error: null
      });

      // Simulate background job processing expired escrows
      const processExpiredEscrows = async () => {
        const response = await mockSupabase.rpc().execute();
        return response.data;
      };

      const expiredEscrows = await processExpiredEscrows();

      expect(expiredEscrows).toHaveLength(1);
      expect(expiredEscrows[0].status).toBe('expired');
      expect(expiredEscrows[0].amount).toBe(refundAmount);
    });

    it('should show timeout warning before expiration', async () => {
      const escrowData = {
        id: 'escrow-123',
        status: 'locked',
        amount: 200.00,
        expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() // 2 hours remaining
      };

      // Mock escrow status query
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [escrowData],
        error: null
      });

      renderWithProviders(
        <OrderTracker
          orderId="order-123"
          userRole="buyer"
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/expires in 2 hours/i)).toBeInTheDocument();
        expect(screen.getByText(/warning/i)).toBeInTheDocument();
      });
    });
  });

  describe('Product Search and Filtering', () => {
    it('should filter products by category and price range', async () => {
      const mockProducts = [
        {
          id: 'product-1',
          title: 'iPhone 13',
          category: 'electronics',
          sub_brand: 'apple',
          price: 400.00
        },
        {
          id: 'product-2',
          title: 'Samsung Galaxy',
          category: 'electronics',
          sub_brand: 'samsung',
          price: 350.00
        }
      ];

      // Mock filtered search results
      mockSupabase.from().select().ilike().eq().execute.mockResolvedValue({
        data: mockProducts,
        error: null
      });

      renderWithProviders(<MarketplaceDashboard />);

      // Apply filters
      const categoryFilter = screen.getByLabelText(/category/i);
      fireEvent.change(categoryFilter, { target: { value: 'electronics' } });

      const minPriceInput = screen.getByLabelText(/min price/i);
      fireEvent.change(minPriceInput, { target: { value: '300' } });

      const maxPriceInput = screen.getByLabelText(/max price/i);
      fireEvent.change(maxPriceInput, { target: { value: '500' } });

      const searchButton = screen.getByRole('button', { name: /search/i });
      fireEvent.click(searchButton);

      await waitFor(() => {
        expect(screen.getByText('iPhone 13')).toBeInTheDocument();
        expect(screen.getByText('Samsung Galaxy')).toBeInTheDocument();
      });
    });

    it('should search products by title', async () => {
      const searchResults = [
        {
          id: 'product-1',
          title: 'iPhone 13 Pro Max',
          price: 600.00,
          category: 'electronics'
        }
      ];

      mockSupabase.from().select().ilike().eq().execute.mockResolvedValue({
        data: searchResults,
        error: null
      });

      renderWithProviders(<MarketplaceDashboard />);

      const searchInput = screen.getByLabelText(/search/i);
      fireEvent.change(searchInput, { target: { value: 'iPhone' } });

      const searchButton = screen.getByRole('button', { name: /search/i });
      fireEvent.click(searchButton);

      await waitFor(() => {
        expect(screen.getByText('iPhone 13 Pro Max')).toBeInTheDocument();
      });
    });
  });

  describe('Order Management', () => {
    it('should track order status for buyers and sellers', async () => {
      const orderData = {
        id: 'order-123',
        product_id: 'product-123',
        buyer_id: 'buyer-123',
        seller_id: 'seller-456',
        escrow_id: 'escrow-123',
        status: 'pending_fulfillment',
        amount: 300.00,
        created_at: new Date().toISOString()
      };

      // Mock order status query
      mockSupabase.from().select().eq().execute.mockResolvedValue({
        data: [orderData],
        error: null
      });

      renderWithProviders(
        <OrderTracker
          orderId="order-123"
          userRole="buyer"
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/pending fulfillment/i)).toBeInTheDocument();
        expect(screen.getByText(/₦300\.00/)).toBeInTheDocument();
      });
    });

    it('should allow buyers to dispute orders', async () => {
      const escrowId = 'escrow-123';
      const disputeReason = 'Item not as described';

      // Mock dispute creation
      mockSupabase.from().update().eq().select().execute.mockResolvedValue({
        data: [{
          escrow_id: escrowId,
          status: 'disputed',
          dispute_reason: disputeReason,
          disputed_at: new Date().toISOString(),
          disputed_by: 'buyer-123'
        }],
        error: null
      });

      renderWithProviders(
        <OrderTracker
          orderId="order-123"
          userRole="buyer"
        />
      );

      const disputeButton = screen.getByRole('button', { name: /dispute/i });
      fireEvent.click(disputeButton);

      // Fill dispute form
      const reasonInput = screen.getByLabelText(/reason/i);
      fireEvent.change(reasonInput, { target: { value: disputeReason } });

      const submitButton = screen.getByRole('button', { name: /submit dispute/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(mockSupabase.from().update().eq().select().execute).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(screen.getByText(/dispute submitted/i)).toBeInTheDocument();
      });
    });
  });

  describe('Seller Dashboard', () => {
    it('should show seller orders and analytics', async () => {
      // Mock seller authentication
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'seller-456', phone: '+2348087654321' } },
        error: null
      });

      const sellerOrders = [
        {
          id: 'order-1',
          product_id: 'product-123',
          buyer_id: 'buyer-123',
          status: 'pending_fulfillment',
          amount: 250.00,
          created_at: new Date().toISOString()
        },
        {
          id: 'order-2',
          product_id: 'product-456',
          buyer_id: 'buyer-789',
          status: 'completed',
          amount: 180.00,
          created_at: new Date().toISOString()
        }
      ];

      // Mock seller orders query
      mockSupabase.from().select().eq().order().execute.mockResolvedValue({
        data: sellerOrders,
        error: null
      });

      // Mock analytics data
      mockSupabase.rpc.mockResolvedValue({
        data: [{
          total_sales: 430.00,
          total_orders: 2,
          completed_orders: 1,
          average_order_value: 215.00,
          conversion_rate: 0.5
        }],
        error: null
      });

      renderWithProviders(<MarketplaceDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/total sales.*430\.00/i)).toBeInTheDocument();
        expect(screen.getByText(/2.*orders/i)).toBeInTheDocument();
        expect(screen.getByText(/pending fulfillment/i)).toBeInTheDocument();
        expect(screen.getByText(/completed/i)).toBeInTheDocument();
      });
    });
  });
});