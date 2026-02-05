import React, { useEffect, useState } from 'react';
import type { User as SupabaseUser, Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import type { User } from '../types';
import { AuthContext, type AuthContextType } from './AuthContextType';

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch user profile from database
  const fetchUserProfile = async (userId: string): Promise<User | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        console.error('Error fetching user profile:', error);
        return null;
      }

      if (data) {
        return {
          id: data.id,
          phone: data.phone || '',
          walletId: data.wallet_id || '',
          role: data.role,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        };
      }

      return null;
    } catch (error) {
      console.error('Error fetching user profile:', error);
      return null;
    }
  };

  // Create user profile if it doesn't exist
  const createUserProfile = async (user: SupabaseUser, phone?: string): Promise<User | null> => {
    try {
      const profileData = {
        id: user.id,
        phone: phone || user.phone || '',
        wallet_id: phone || user.phone || '',
        role: 'buyer' as const,
      };

      const { data, error } = await supabase
        .from('profiles')
        .insert(profileData)
        .select()
        .single();

      if (error) {
        console.error('Error creating user profile:', error);
        return null;
      }

      if (data) {
        // Also create initial balance
        await supabase
          .from('balances')
          .insert({
            user_id: user.id,
            amount: 0.00,
          });

        return {
          id: data.id,
          phone: data.phone || '',
          walletId: data.wallet_id || '',
          role: data.role,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        };
      }

      return null;
    } catch (error) {
      console.error('Error creating user profile:', error);
      return null;
    }
  };

  // Handle auth state changes
  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        fetchUserProfile(session.user.id).then((profile) => {
          if (!profile) {
            // Create profile if it doesn't exist
            createUserProfile(session.user, session.user.phone).then(setUserProfile);
          } else {
            setUserProfile(profile);
          }
        });
      }
      
      setLoading(false);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        let profile = await fetchUserProfile(session.user.id);
        
        if (!profile) {
          // Create profile if it doesn't exist
          profile = await createUserProfile(session.user, session.user.phone);
        }
        
        setUserProfile(profile);
      } else {
        setUserProfile(null);
      }

      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Sign in with phone (OTP)
  const signInWithPhone = async (phone: string) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: phone,
        options: {
          channel: 'sms',
        },
      });

      return { error };
    } catch (error) {
      return { error };
    }
  };

  // Sign in with email and password
  const signInWithEmail = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      return { error };
    } catch (error) {
      return { error };
    }
  };

  // Verify OTP
  const signInWithOtp = async (phone: string, token: string) => {
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token,
        type: 'sms',
      });

      return { error };
    } catch (error) {
      return { error };
    }
  };

  // Sign up with email and password
  const signUp = async (email: string, password: string, phone?: string) => {
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        phone,
        options: {
          data: {
            phone: phone,
          },
        },
      });

      return { error };
    } catch (error) {
      return { error };
    }
  };

  // Sign out
  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      return { error };
    } catch (error) {
      return { error };
    }
  };

  // Resend OTP
  const resendOtp = async (phone: string) => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'sms',
        phone: phone,
      });

      return { error };
    } catch (error) {
      return { error };
    }
  };

  const value: AuthContextType = {
    user,
    userProfile,
    session,
    loading,
    signInWithPhone,
    signInWithEmail,
    signInWithOtp,
    signUp,
    signOut,
    resendOtp,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};