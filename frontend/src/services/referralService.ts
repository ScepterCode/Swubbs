import { supabase } from './supabase';
import { 
  ReferralStats, 
  ReferralEarnings, 
  ReferralTreeNode, 
  ReferralAnalytics,
  ReferralCodeRequest,
  ReferralCodeResponse,
  ReferralDashboardData,
  Commission
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

class ReferralService {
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

  async generateReferralCode(request: ReferralCodeRequest = {}): Promise<ReferralCodeResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/generate-code`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          custom_code: request.customCode,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed to generate referral code: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        referralCode: data.referral_code,
        referralLink: data.referral_link,
        createdAt: data.created_at,
      };
    } catch (error) {
      console.error('Error generating referral code:', error);
      throw error;
    }
  }

  async getReferralStats(): Promise<ReferralStats> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/stats`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral stats: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        totalReferrals: data.total_referrals,
        directReferrals: data.direct_referrals,
        totalCommissions: parseFloat(data.total_commissions),
        thisMonthCommissions: parseFloat(data.this_month_commissions),
        activeReferrals: data.active_referrals,
      };
    } catch (error) {
      console.error('Error fetching referral stats:', error);
      throw error;
    }
  }

  async getReferralEarnings(): Promise<ReferralEarnings> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/earnings`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral earnings: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        level1Earnings: parseFloat(data.level_1_earnings),
        level2Earnings: parseFloat(data.level_2_earnings),
        level3Earnings: parseFloat(data.level_3_earnings),
        totalEarnings: parseFloat(data.total_earnings),
        pendingPayouts: parseFloat(data.pending_payouts),
      };
    } catch (error) {
      console.error('Error fetching referral earnings:', error);
      throw error;
    }
  }

  async getReferralTree(maxDepth: number = 3): Promise<ReferralTreeNode[]> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/tree?max_depth=${maxDepth}`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral tree: ${response.statusText}`);
      }

      const data = await response.json();
      return data.tree.map((node: any) => ({
        level: node.level,
        referrerId: node.referrer_id,
        referredId: node.referred_id,
        referralCode: node.referral_code,
        createdAt: node.created_at,
        totalCommissions: parseFloat(node.total_commissions),
        userPhone: node.user_phone,
        userRole: node.user_role,
      }));
    } catch (error) {
      console.error('Error fetching referral tree:', error);
      throw error;
    }
  }

  async getReferralAnalytics(period: string = 'monthly'): Promise<ReferralAnalytics> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/analytics?period=${period}`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral analytics: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        period: data.period,
        newReferrals: data.new_referrals,
        activeReferrals: data.active_referrals,
        commissionEarned: parseFloat(data.commission_earned),
        conversionRate: data.conversion_rate,
        topPerformers: data.top_performers.map((performer: any) => ({
          userId: performer.user_id,
          phone: performer.phone,
          commissions: parseFloat(performer.commissions),
          referrals: performer.referrals,
        })),
      };
    } catch (error) {
      console.error('Error fetching referral analytics:', error);
      throw error;
    }
  }

  async getCommissionHistory(
    page: number = 1,
    pageSize: number = 20,
    level?: number
  ): Promise<{
    commissions: Commission[];
    totalCount: number;
    page: number;
    pageSize: number;
    hasNext: boolean;
  }> {
    try {
      const headers = await this.getAuthHeaders();
      
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      });
      
      if (level) {
        params.append('level', level.toString());
      }
      
      const response = await fetch(
        `${API_BASE_URL}/referrals/commissions?${params.toString()}`,
        { headers }
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch commission history: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        commissions: data.commissions.map((commission: any) => ({
          id: commission.id,
          referrerId: commission.referrer_id,
          referredId: commission.referred_id,
          transactionId: commission.transaction_id,
          amount: parseFloat(commission.amount),
          level: commission.level,
          createdAt: commission.created_at,
        })),
        totalCount: data.total_count,
        page: data.page,
        pageSize: data.page_size,
        hasNext: data.has_next,
      };
    } catch (error) {
      console.error('Error fetching commission history:', error);
      throw error;
    }
  }

  async getReferralDashboard(): Promise<ReferralDashboardData> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/dashboard`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral dashboard: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        stats: {
          totalReferrals: data.stats.total_referrals,
          directReferrals: data.stats.direct_referrals,
          totalCommissions: parseFloat(data.stats.total_commissions),
          thisMonthCommissions: parseFloat(data.stats.this_month_commissions),
          activeReferrals: data.stats.active_referrals,
        },
        earnings: {
          level1Earnings: parseFloat(data.earnings.level_1_earnings),
          level2Earnings: parseFloat(data.earnings.level_2_earnings),
          level3Earnings: parseFloat(data.earnings.level_3_earnings),
          totalEarnings: parseFloat(data.earnings.total_earnings),
          pendingPayouts: parseFloat(data.earnings.pending_payouts),
        },
        analytics: {
          period: data.analytics.period,
          newReferrals: data.analytics.new_referrals,
          activeReferrals: data.analytics.active_referrals,
          commissionEarned: parseFloat(data.analytics.commission_earned),
          conversionRate: data.analytics.conversion_rate,
          topPerformers: data.analytics.top_performers.map((performer: any) => ({
            userId: performer.user_id,
            phone: performer.phone,
            commissions: parseFloat(performer.commissions),
            referrals: performer.referrals,
          })),
        },
        referralCode: data.referral_code,
        referralLink: data.referral_link,
        recentCommissions: data.recent_commissions.map((commission: any) => ({
          id: commission.id,
          referrerId: commission.referrer_id,
          referredId: commission.referred_id,
          transactionId: commission.transaction_id,
          amount: parseFloat(commission.amount),
          level: commission.level,
          createdAt: commission.created_at,
        })),
      };
    } catch (error) {
      console.error('Error fetching referral dashboard:', error);
      throw error;
    }
  }

  async getMyReferralCode(): Promise<{
    hasCode: boolean;
    referralCode?: string;
    referralLink?: string;
    message: string;
  }> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/referrals/my-code`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch referral code: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        hasCode: data.has_code,
        referralCode: data.referral_code,
        referralLink: data.referral_link,
        message: data.message,
      };
    } catch (error) {
      console.error('Error fetching referral code:', error);
      throw error;
    }
  }

  async validateReferralCode(referralCode: string): Promise<{
    isValid: boolean;
    referrerId?: string;
    referrerPhone?: string;
    commissionRate?: number;
    errorMessage?: string;
  }> {
    try {
      const response = await fetch(`${API_BASE_URL}/referrals/validate-code/${referralCode}`);

      if (!response.ok) {
        throw new Error(`Failed to validate referral code: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        isValid: data.is_valid,
        referrerId: data.referrer_id,
        referrerPhone: data.referrer_phone,
        commissionRate: data.commission_rate ? parseFloat(data.commission_rate) : undefined,
        errorMessage: data.error_message,
      };
    } catch (error) {
      console.error('Error validating referral code:', error);
      return {
        isValid: false,
        errorMessage: 'Validation error occurred',
      };
    }
  }

  // Real-time commission subscription
  subscribeToCommissionUpdates(userId: string, callback: (commission: Commission) => void) {
    const channel = supabase
      .channel('commission-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'commissions',
          filter: `referrer_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new) {
            callback({
              id: payload.new.id,
              referrerId: payload.new.referrer_id,
              referredId: payload.new.referred_id,
              transactionId: payload.new.transaction_id,
              amount: parseFloat(payload.new.amount),
              level: payload.new.level,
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

  // Real-time referral subscription
  subscribeToReferralUpdates(userId: string, callback: (referral: any) => void) {
    const channel = supabase
      .channel('referral-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'referrals',
          filter: `referrer_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new) {
            callback(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }
}

export const referralService = new ReferralService();