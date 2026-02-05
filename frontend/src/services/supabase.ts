import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

// Database types for better TypeScript support
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          phone: string | null;
          wallet_id: string | null;
          role: 'buyer' | 'seller' | 'affiliate' | 'admin';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          phone?: string | null;
          wallet_id?: string | null;
          role?: 'buyer' | 'seller' | 'affiliate' | 'admin';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          phone?: string | null;
          wallet_id?: string | null;
          role?: 'buyer' | 'seller' | 'affiliate' | 'admin';
          created_at?: string;
          updated_at?: string;
        };
      };
      balances: {
        Row: {
          user_id: string;
          amount: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          amount?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          amount?: number;
          updated_at?: string;
        };
      };
      transactions: {
        Row: {
          id: string;
          type: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
          from_user_id: string | null;
          to_user_id: string | null;
          amount: number;
          status: 'pending' | 'completed' | 'failed' | 'cancelled';
          metadata: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          type: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
          from_user_id?: string | null;
          to_user_id?: string | null;
          amount: number;
          status?: 'pending' | 'completed' | 'failed' | 'cancelled';
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          type?: 'transfer' | 'purchase' | 'commission' | 'crypto_swap';
          from_user_id?: string | null;
          to_user_id?: string | null;
          amount?: number;
          status?: 'pending' | 'completed' | 'failed' | 'cancelled';
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
      };
    };
  };
};