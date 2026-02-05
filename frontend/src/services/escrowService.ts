import { supabase } from './supabase';
import type { Escrow } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export interface EscrowCreateRequest {
  sellerId: string;
  amount: number;
  productId?: string;
  expiresInHours?: number;
  description?: string;
}

export interface EscrowReleaseRequest {
  escrowId: string;
  pin: string;
}

export interface EscrowCreateResponse {
  success: boolean;
  escrowId: string;
  transactionId: string;
  pin: string;
  expiresAt: string;
  message: string;
}

export interface EscrowReleaseResponse {
  success: boolean;
  message: string;
}

export interface EscrowStatusResponse {
  escrowId: string;
  status: 'locked' | 'released' | 'expired' | 'disputed';
  amount: number;
  expiresAt: string | null;
  buyerId: string;
  sellerId: string;
  createdAt: string;
}

class EscrowService {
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

  async createEscrow(request: EscrowCreateRequest): Promise<EscrowCreateResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/escrow/create`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          seller_id: request.sellerId,
          amount: request.amount,
          product_id: request.productId,
          expires_in_hours: request.expiresInHours || 72,
          description: request.description,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to create escrow: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: data.success,
        escrowId: data.escrow_id,
        transactionId: data.transaction_id,
        pin: data.pin,
        expiresAt: data.expires_at,
        message: data.message,
      };
    } catch (error) {
      console.error('Error creating escrow:', error);
      throw error;
    }
  }

  async releaseEscrow(request: EscrowReleaseRequest): Promise<EscrowReleaseResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/escrow/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          escrow_id: request.escrowId,
          pin: request.pin,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to release escrow: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: data.success,
        message: data.message,
      };
    } catch (error) {
      console.error('Error releasing escrow:', error);
      throw error;
    }
  }

  async getEscrow(escrowId: string): Promise<Escrow> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/escrow/${escrowId}`, {
        headers,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to fetch escrow: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        id: data.id,
        transactionId: data.transaction_id,
        buyerId: data.buyer_id,
        sellerId: data.seller_id,
        amount: parseFloat(data.amount),
        pinHash: data.pin_hash,
        status: data.status,
        expiresAt: data.expires_at,
        createdAt: data.created_at,
      };
    } catch (error) {
      console.error('Error fetching escrow:', error);
      throw error;
    }
  }

  async getUserEscrows(
    status?: 'locked' | 'released' | 'expired' | 'disputed',
    asBuyer: boolean = true,
    asSeller: boolean = true
  ): Promise<Escrow[]> {
    try {
      const headers = await this.getAuthHeaders();
      const params = new URLSearchParams();
      
      if (status) {
        params.append('status', status);
      }
      params.append('as_buyer', asBuyer.toString());
      params.append('as_seller', asSeller.toString());

      const response = await fetch(
        `${API_BASE_URL}/escrow/?${params.toString()}`,
        { headers }
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch user escrows: ${response.statusText}`);
      }

      const data = await response.json();
      return data.map((escrow: any) => ({
        id: escrow.id,
        transactionId: escrow.transaction_id,
        buyerId: escrow.buyer_id,
        sellerId: escrow.seller_id,
        amount: parseFloat(escrow.amount),
        pinHash: escrow.pin_hash,
        status: escrow.status,
        expiresAt: escrow.expires_at,
        createdAt: escrow.created_at,
      }));
    } catch (error) {
      console.error('Error fetching user escrows:', error);
      throw error;
    }
  }

  async disputeEscrow(escrowId: string, reason: string): Promise<{ success: boolean; message: string }> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/escrow/${escrowId}/dispute`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to dispute escrow: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error disputing escrow:', error);
      throw error;
    }
  }

  async getEscrowStatus(escrowId: string): Promise<EscrowStatusResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/escrow/status/${escrowId}`, {
        headers,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to fetch escrow status: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        escrowId: data.escrow_id,
        status: data.status,
        amount: parseFloat(data.amount),
        expiresAt: data.expires_at,
        buyerId: data.buyer_id,
        sellerId: data.seller_id,
        createdAt: data.created_at,
      };
    } catch (error) {
      console.error('Error fetching escrow status:', error);
      throw error;
    }
  }

  // Real-time escrow subscription
  subscribeToEscrowChanges(userId: string, callback: (escrow: Escrow) => void) {
    const channel = supabase
      .channel('escrow-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'escrows',
          filter: `or(buyer_id.eq.${userId},seller_id.eq.${userId})`,
        },
        (payload) => {
          if (payload.new) {
            callback({
              id: payload.new.id,
              transactionId: payload.new.transaction_id,
              buyerId: payload.new.buyer_id,
              sellerId: payload.new.seller_id,
              amount: parseFloat(payload.new.amount),
              pinHash: payload.new.pin_hash,
              status: payload.new.status,
              expiresAt: payload.new.expires_at,
              createdAt: payload.new.created_at,
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }
}

export const escrowService = new EscrowService();