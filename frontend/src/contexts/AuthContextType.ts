import { createContext } from 'react';
import type { User as SupabaseUser, Session } from '@supabase/supabase-js';
import type { User } from '../types';

export interface AuthContextType {
  user: SupabaseUser | null;
  userProfile: User | null;
  session: Session | null;
  loading: boolean;
  signInWithPhone: (phone: string) => Promise<{ error: unknown }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: unknown }>;
  signInWithOtp: (phone: string, token: string) => Promise<{ error: unknown }>;
  signUp: (email: string, password: string, phone?: string) => Promise<{ error: unknown }>;
  signOut: () => Promise<{ error: unknown }>;
  resendOtp: (phone: string) => Promise<{ error: unknown }>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);