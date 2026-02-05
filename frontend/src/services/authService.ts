/**
 * Authentication service for handling user login, signup, and OTP verification
 */

import { supabase } from './supabase';
import { apiClient } from './apiClient';

export interface OTPRequest {
  phone: string;
}

export interface OTPVerification {
  phone: string;
  otp: string;
}

export interface AuthResponse {
  success: boolean;
  user?: any;
  tokens?: {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
  };
  is_new_user?: boolean;
  message?: string;
  error?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupData {
  email: string;
  password: string;
  phone?: string;
  role?: 'buyer' | 'seller' | 'affiliate';
}

class AuthService {
  private readonly TOKEN_KEY = 'swubs_auth_token';
  private readonly REFRESH_TOKEN_KEY = 'swubs_refresh_token';
  private readonly USER_KEY = 'swubs_user';

  /**
   * Send OTP to phone number
   */
  async sendOTP(phone: string): Promise<{ success: boolean; message?: string; error?: string; expires_in?: number }> {
    try {
      const response = await apiClient.post('/auth/otp/send', { phone });
      return response.data;
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.detail || 'Failed to send OTP'
      };
    }
  }

  /**
   * Verify OTP and authenticate user
   */
  async verifyOTP(phone: string, otp: string): Promise<AuthResponse> {
    try {
      const response = await apiClient.post('/auth/otp/verify', { phone, otp });
      const authResponse: AuthResponse = response.data;

      if (authResponse.success && authResponse.tokens) {
        // Store tokens and user data
        this.storeAuthData(authResponse.tokens, authResponse.user);
      }

      return authResponse;
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.detail || 'Failed to verify OTP'
      };
    }
  }

  /**
   * Login with email and password (Supabase Auth)
   */
  async loginWithEmail(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password
      });

      if (error) {
        return {
          success: false,
          error: error.message
        };
      }

      if (data.user && data.session) {
        // Store Supabase session
        localStorage.setItem(this.TOKEN_KEY, data.session.access_token);
        localStorage.setItem(this.REFRESH_TOKEN_KEY, data.session.refresh_token);
        localStorage.setItem(this.USER_KEY, JSON.stringify(data.user));

        return {
          success: true,
          user: data.user,
          tokens: {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            token_type: 'bearer',
            expires_in: data.session.expires_in || 3600
          },
          is_new_user: false
        };
      }

      return {
        success: false,
        error: 'Authentication failed'
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Login failed'
      };
    }
  }

  /**
   * Sign up with email and password (Supabase Auth)
   */
  async signupWithEmail(signupData: SignupData): Promise<AuthResponse> {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: signupData.email,
        password: signupData.password,
        options: {
          data: {
            phone: signupData.phone,
            role: signupData.role || 'buyer'
          }
        }
      });

      if (error) {
        return {
          success: false,
          error: error.message
        };
      }

      if (data.user) {
        return {
          success: true,
          user: data.user,
          is_new_user: true,
          message: 'Please check your email to confirm your account'
        };
      }

      return {
        success: false,
        error: 'Signup failed'
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Signup failed'
      };
    }
  }

  /**
   * Refresh access token
   */
  async refreshToken(): Promise<AuthResponse> {
    try {
      const refreshToken = localStorage.getItem(this.REFRESH_TOKEN_KEY);
      
      if (!refreshToken) {
        return {
          success: false,
          error: 'No refresh token available'
        };
      }

      const response = await apiClient.post('/auth/refresh', {
        refresh_token: refreshToken
      });

      const result = response.data;

      if (result.success && result.tokens) {
        // Update stored tokens
        localStorage.setItem(this.TOKEN_KEY, result.tokens.access_token);
        localStorage.setItem(this.REFRESH_TOKEN_KEY, result.tokens.refresh_token);

        return {
          success: true,
          tokens: result.tokens
        };
      }

      return {
        success: false,
        error: 'Token refresh failed'
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.detail || 'Token refresh failed'
      };
    }
  }

  /**
   * Logout user
   */
  async logout(): Promise<void> {
    try {
      // Sign out from Supabase
      await supabase.auth.signOut();
      
      // Clear local storage
      this.clearAuthData();
    } catch (error) {
      console.error('Logout error:', error);
      // Clear local storage even if Supabase logout fails
      this.clearAuthData();
    }
  }

  /**
   * Get current user from storage
   */
  getCurrentUser(): any | null {
    try {
      const userStr = localStorage.getItem(this.USER_KEY);
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  }

  /**
   * Get current access token
   */
  getAccessToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  /**
   * Get current refresh token
   */
  getRefreshToken(): string | null {
    return localStorage.getItem(this.REFRESH_TOKEN_KEY);
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    const token = this.getAccessToken();
    const user = this.getCurrentUser();
    return !!(token && user);
  }

  /**
   * Get user profile from API
   */
  async getUserProfile(): Promise<any | null> {
    try {
      const response = await apiClient.get('/auth/profile');
      return response.data;
    } catch (error) {
      console.error('Failed to get user profile:', error);
      return null;
    }
  }

  /**
   * Update user profile
   */
  async updateProfile(updates: any): Promise<{ success: boolean; user?: any; error?: string }> {
    try {
      const response = await apiClient.put('/auth/profile', updates);
      
      // Update stored user data
      const updatedUser = response.data;
      localStorage.setItem(this.USER_KEY, JSON.stringify(updatedUser));

      return {
        success: true,
        user: updatedUser
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.detail || 'Failed to update profile'
      };
    }
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`
      });

      if (error) {
        return {
          success: false,
          error: error.message
        };
      }

      return {
        success: true,
        message: 'Password reset email sent'
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to send password reset email'
      };
    }
  }

  /**
   * Store authentication data
   */
  private storeAuthData(tokens: any, user: any): void {
    localStorage.setItem(this.TOKEN_KEY, tokens.access_token);
    localStorage.setItem(this.REFRESH_TOKEN_KEY, tokens.refresh_token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  }

  /**
   * Clear authentication data
   */
  private clearAuthData(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  }

  /**
   * Setup automatic token refresh
   */
  setupTokenRefresh(): void {
    const refreshInterval = 25 * 60 * 1000; // 25 minutes

    setInterval(async () => {
      if (this.isAuthenticated()) {
        const result = await this.refreshToken();
        if (!result.success) {
          console.warn('Token refresh failed, user may need to re-authenticate');
        }
      }
    }, refreshInterval);
  }
}

export const authService = new AuthService();