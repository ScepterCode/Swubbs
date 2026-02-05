import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import ReferralDashboard from '../ReferralDashboard';
import { useAuth } from '../../../hooks/useAuth';
import { useReferralStore } from '../../../stores/referralStore';

// Mock the hooks
vi.mock('../../../hooks/useAuth');
vi.mock('../../../stores/referralStore');

// Mock the child components
vi.mock('../ReferralStatsCard', () => ({
  default: ({ stats }: any) => <div data-testid="stats-card">{stats ? 'Stats loaded' : 'No stats'}</div>
}));

vi.mock('../ReferralEarningsCard', () => ({
  default: ({ earnings }: any) => <div data-testid="earnings-card">{earnings ? 'Earnings loaded' : 'No earnings'}</div>
}));

vi.mock('../ReferralLinkGenerator', () => ({
  default: ({ referralCode }: any) => <div data-testid="link-generator">{referralCode ? `Code: ${referralCode}` : 'No code'}</div>
}));

vi.mock('../ReferralAnalyticsChart', () => ({
  default: ({ analytics }: any) => <div data-testid="analytics-chart">{analytics ? 'Analytics loaded' : 'No analytics'}</div>
}));

vi.mock('../RecentCommissions', () => ({
  default: ({ commissions }: any) => <div data-testid="recent-commissions">{commissions?.length || 0} commissions</div>
}));

const mockUseAuth = useAuth as any;
const mockUseReferralStore = useReferralStore as any;

describe('ReferralDashboard', () => {
  const mockUser = {
    id: 'user-123',
    phone: '+2341234567890',
    walletId: '+2341234567890',
    role: 'buyer' as const,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  };

  const mockDashboardData = {
    stats: {
      totalReferrals: 5,
      directReferrals: 3,
      totalCommissions: 150.50,
      thisMonthCommissions: 45.25,
      activeReferrals: 2,
    },
    earnings: {
      level1Earnings: 100.00,
      level2Earnings: 30.50,
      level3Earnings: 20.00,
      totalEarnings: 150.50,
      pendingPayouts: 0,
    },
    analytics: {
      period: 'monthly',
      newReferrals: 2,
      activeReferrals: 2,
      commissionEarned: 45.25,
      conversionRate: 0.4,
      topPerformers: [],
    },
    referralCode: 'TESTCODE123',
    referralLink: 'https://swubs.app/signup?ref=TESTCODE123',
    recentCommissions: [
      {
        id: 'comm-1',
        referrerId: 'user-123',
        referredId: 'user-456',
        transactionId: 'tx-1',
        amount: 25.00,
        level: 1,
        createdAt: '2024-01-15T10:00:00Z',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    mockUseAuth.mockReturnValue({
      user: mockUser,
    });

    mockUseReferralStore.mockReturnValue({
      dashboardData: null,
      isLoading: false,
      error: null,
      fetchDashboardData: vi.fn(),
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });
  });

  it('renders loading state correctly', () => {
    mockUseReferralStore.mockReturnValue({
      dashboardData: null,
      isLoading: true,
      error: null,
      fetchDashboardData: vi.fn(),
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    // Loading skeleton should be visible
    expect(document.querySelector('.animate-pulse')).toBeInTheDocument();
    // Should not show the header text during loading
    expect(screen.queryByText('Referral Dashboard')).not.toBeInTheDocument();
  });

  it('renders error state correctly', () => {
    const mockError = 'Failed to load dashboard data';
    mockUseReferralStore.mockReturnValue({
      dashboardData: null,
      isLoading: false,
      error: mockError,
      fetchDashboardData: vi.fn(),
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    expect(screen.getByText('Failed to load referral dashboard')).toBeInTheDocument();
    expect(screen.getByText(mockError)).toBeInTheDocument();
    expect(screen.getByText('Try Again')).toBeInTheDocument();
    expect(screen.getByText('Dismiss')).toBeInTheDocument();
  });

  it('renders dashboard with data correctly', () => {
    mockUseReferralStore.mockReturnValue({
      dashboardData: mockDashboardData,
      isLoading: false,
      error: null,
      fetchDashboardData: vi.fn(),
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    expect(screen.getByText('Referral Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Track your referrals and earnings')).toBeInTheDocument();
    
    // Check that child components receive data
    expect(screen.getByTestId('stats-card')).toHaveTextContent('Stats loaded');
    expect(screen.getByTestId('earnings-card')).toHaveTextContent('Earnings loaded');
    expect(screen.getByTestId('link-generator')).toHaveTextContent('Code: TESTCODE123');
    expect(screen.getByTestId('analytics-chart')).toHaveTextContent('Analytics loaded');
    expect(screen.getByTestId('recent-commissions')).toHaveTextContent('1 commissions');
  });

  it('calls fetchDashboardData on mount when user is available', async () => {
    const mockFetchDashboardData = vi.fn();
    const mockSubscribeToUpdates = vi.fn(() => vi.fn());
    
    mockUseReferralStore.mockReturnValue({
      dashboardData: null,
      isLoading: false,
      error: null,
      fetchDashboardData: mockFetchDashboardData,
      subscribeToUpdates: mockSubscribeToUpdates,
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    await waitFor(() => {
      expect(mockFetchDashboardData).toHaveBeenCalledTimes(1);
      expect(mockSubscribeToUpdates).toHaveBeenCalledWith(mockUser.id);
    });
  });

  it('does not call fetchDashboardData when user is not available', () => {
    const mockFetchDashboardData = vi.fn();
    
    mockUseAuth.mockReturnValue({
      user: null,
    });
    
    mockUseReferralStore.mockReturnValue({
      dashboardData: null,
      isLoading: false,
      error: null,
      fetchDashboardData: mockFetchDashboardData,
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    expect(mockFetchDashboardData).not.toHaveBeenCalled();
  });

  it('displays performance insights when analytics data is available', () => {
    mockUseReferralStore.mockReturnValue({
      dashboardData: mockDashboardData,
      isLoading: false,
      error: null,
      fetchDashboardData: vi.fn(),
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    expect(screen.getByText('Performance Insights')).toBeInTheDocument();
    expect(screen.getByText('40.0%')).toBeInTheDocument(); // Conversion rate
    expect(screen.getByText('₦45.25')).toBeInTheDocument(); // This month earnings
    expect(screen.getByText('5')).toBeInTheDocument(); // Total referrals
  });

  it('handles refresh functionality', async () => {
    const mockFetchDashboardData = vi.fn();
    
    mockUseReferralStore.mockReturnValue({
      dashboardData: mockDashboardData,
      isLoading: false,
      error: null,
      fetchDashboardData: mockFetchDashboardData,
      subscribeToUpdates: vi.fn(() => vi.fn()),
      clearError: vi.fn(),
    });

    render(<ReferralDashboard />);
    
    const refreshButton = screen.getByText('Refresh');
    refreshButton.click();
    
    await waitFor(() => {
      expect(mockFetchDashboardData).toHaveBeenCalledTimes(2); // Once on mount, once on refresh
    });
  });
});