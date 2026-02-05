import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import * as fc from 'fast-check';
import { AuthProvider } from '../../../contexts/AuthContext';
import { AuthContainer } from '../AuthContainer';
import { LoginForm } from '../LoginForm';
import { useAuthStore } from '../../../stores/authStore';

// Mock Supabase
vi.mock('../../../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithOtp: vi.fn(),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resend: vi.fn(),
      verifyOtp: vi.fn(),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: null, error: null })
        })
      }),
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: null, error: null })
        })
      })
    })
  }
}));

// Import after mocking
import { supabase } from '../../../services/supabase';

// Test wrapper component
const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          {children}
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

// Mock PWA install prompt event
const createMockInstallPromptEvent = () => ({
  preventDefault: vi.fn(),
  prompt: vi.fn().mockResolvedValue(undefined),
  userChoice: Promise.resolve({ outcome: 'accepted' as const }),
});

describe('Authentication UI Property Tests - Simplified', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset auth store state
    useAuthStore.getState().resetAuthState();
    useAuthStore.getState().setShowInstallPrompt(false);
    useAuthStore.getState().setDeferredPrompt(null);
    // Clear DOM
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.clearAllMocks();
    // Clean up DOM after each test
    document.body.innerHTML = '';
  });

  /**
   * **Property 4: Authentication completion shows PWA install prompt**
   * **Validates: Requirements 1.4, 1.5**
   */
  describe('Property 4: Authentication completion shows PWA install prompt', () => {
    it('should show PWA install prompt when user is authenticated and deferred prompt exists', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(), // userAcceptsInstall
          async (userAcceptsInstall) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Setup authenticated user
            const mockUser = {
              id: 'test-user-id',
              email: 'test@example.com',
              phone: '+2348012345678',
            };

            const mockSession = {
              user: mockUser,
              access_token: 'mock-token',
            };

            // Setup mock deferred prompt
            const mockPromptEvent = {
              ...createMockInstallPromptEvent(),
              userChoice: Promise.resolve({ 
                outcome: userAcceptsInstall ? 'accepted' as const : 'dismissed' as const 
              }),
            };

            // Mock Supabase auth responses
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: mockSession }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            // Setup auth store with deferred prompt
            useAuthStore.getState().setDeferredPrompt(mockPromptEvent as any);
            useAuthStore.getState().setShowInstallPrompt(true);

            const { unmount } = render(
              <TestWrapper>
                <AuthContainer onAuthSuccess={() => {}} />
              </TestWrapper>
            );

            try {
              // Property assertion: PWA install prompt should be shown
              await waitFor(() => {
                expect(screen.getByText('Install Swubs')).toBeInTheDocument();
              });

              // Test install button interaction
              const installButton = screen.getByText('Install App');
              fireEvent.click(installButton);

              // Verify prompt was called
              await waitFor(() => {
                expect(mockPromptEvent.prompt).toHaveBeenCalled();
              });

              // Property assertion: User choice should be handled correctly
              await waitFor(() => {
                if (userAcceptsInstall) {
                  // App should be marked as installed
                  expect(useAuthStore.getState().isInstalled).toBe(true);
                  expect(useAuthStore.getState().showInstallPrompt).toBe(false);
                } else {
                  // Install prompt should be hidden
                  expect(useAuthStore.getState().showInstallPrompt).toBe(false);
                }
              });
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 3, timeout: 10000 }
      );
    }, 15000);
  });

  /**
   * **Property 5: Authentication failures return descriptive errors**
   * **Validates: Requirements 1.4, 1.5**
   */
  describe('Property 5: Authentication failures return descriptive errors', () => {
    it('should display descriptive errors for phone authentication failures', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(
            'invalid_credentials',
            'network_error',
            'rate_limit_exceeded',
            'invalid_phone'
          ),
          async (errorType) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Setup error responses based on error type
            const mockError = {
              message: getErrorMessage(errorType),
            };

            // Configure mock responses for phone auth
            vi.mocked(supabase.auth.signInWithOtp).mockResolvedValue({ error: mockError });

            // Mock initial auth state
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: null }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            const { unmount } = render(
              <TestWrapper>
                <LoginForm />
              </TestWrapper>
            );

            try {
              // Fill phone form and submit
              const phoneInput = screen.getByPlaceholderText('+234 801 234 5678');
              const submitButton = screen.getByText('Send OTP');

              fireEvent.change(phoneInput, { target: { value: '+2348012345678' } });
              fireEvent.click(submitButton);

              // Property assertion: Error message should be descriptive and visible
              const expectedErrorMessage = getExpectedErrorDisplay(errorType);
              if (expectedErrorMessage) {
                await waitFor(() => {
                  const errorElement = screen.getByText(expectedErrorMessage);
                  expect(errorElement).toBeInTheDocument();
                }, { timeout: 3000 });
              }
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 4, timeout: 15000 }
      );
    }, 20000);

    it('should display validation errors for invalid phone numbers', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 20 }).filter(s => !s.match(/^(\+234|234|0)[789][01]\d{8}$/)),
          async (invalidPhone) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Mock initial auth state
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: null }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            const { unmount } = render(
              <TestWrapper>
                <LoginForm />
              </TestWrapper>
            );

            try {
              // Fill form with invalid phone and submit
              const phoneInput = screen.getByPlaceholderText('+234 801 234 5678');
              const submitButton = screen.getByText('Send OTP');

              fireEvent.change(phoneInput, { target: { value: invalidPhone } });
              fireEvent.click(submitButton);

              // Property assertion: Validation error should be shown
              await waitFor(() => {
                const errorElement = screen.getByText('Please enter a valid Nigerian phone number');
                expect(errorElement).toBeInTheDocument();
              }, { timeout: 2000 });
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 5, timeout: 15000 }
      );
    }, 20000);
  });
});

// Helper functions
function getErrorMessage(errorType: string): string {
  const errorMessages = {
    'invalid_credentials': 'Invalid login credentials',
    'network_error': 'Network error occurred',
    'rate_limit_exceeded': 'Too many requests. Please try again later.',
    'invalid_phone': 'Invalid phone number',
  };
  return errorMessages[errorType as keyof typeof errorMessages] || 'Unknown error';
}

function getExpectedErrorDisplay(errorType: string): string | null {
  const displayMessages = {
    'invalid_credentials': 'Invalid login credentials',
    'network_error': 'Network error occurred',
    'rate_limit_exceeded': 'Too many requests. Please try again later.',
    'invalid_phone': 'Invalid phone number',
  };
  return displayMessages[errorType as keyof typeof displayMessages] || null;
}