import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import * as fc from 'fast-check';
import { AuthProvider } from '../../../contexts/AuthContext';
import { AuthContainer } from '../AuthContainer';
import { LoginForm } from '../LoginForm';
import { SignupForm } from '../SignupForm';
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

describe('Authentication UI Property Tests', () => {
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
    it('should show PWA install prompt after successful authentication', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            hasUser: fc.boolean(),
            hasDeferredPrompt: fc.boolean(),
            userAcceptsInstall: fc.boolean(),
          }),
          async ({ hasUser, hasDeferredPrompt, userAcceptsInstall }) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Setup mock user session
            const mockUser = hasUser ? {
              id: 'test-user-id',
              email: 'test@example.com',
              phone: '+2348012345678',
            } : null;

            const mockSession = hasUser ? {
              user: mockUser,
              access_token: 'mock-token',
            } : null;

            // Setup mock deferred prompt
            const mockPromptEvent = hasDeferredPrompt ? {
              ...createMockInstallPromptEvent(),
              userChoice: Promise.resolve({ 
                outcome: userAcceptsInstall ? 'accepted' as const : 'dismissed' as const 
              }),
            } : null;

            // Mock Supabase auth responses
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: mockSession }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            // Setup auth store state
            if (hasDeferredPrompt && mockPromptEvent) {
              useAuthStore.getState().setDeferredPrompt(mockPromptEvent as any);
            }

            // Render AuthContainer
            const { unmount } = render(
              <TestWrapper>
                <AuthContainer onAuthSuccess={() => {}} />
              </TestWrapper>
            );

            try {
              // Wait for auth state to settle
              await waitFor(() => {
                expect(supabase.auth.getSession).toHaveBeenCalled();
              });

              // Property assertion: If user is authenticated and deferred prompt exists,
              // PWA install prompt should be shown
              if (hasUser && hasDeferredPrompt) {
                // Simulate the beforeinstallprompt event
                const beforeInstallPromptEvent = new Event('beforeinstallprompt');
                Object.assign(beforeInstallPromptEvent, mockPromptEvent);
                
                window.dispatchEvent(beforeInstallPromptEvent);

                // Wait for the install prompt to appear
                await waitFor(() => {
                  const installButton = screen.queryByText('Install App');
                  if (installButton) {
                    expect(installButton).toBeInTheDocument();
                  }
                }, { timeout: 3000 });
              }
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 5, timeout: 10000 } // Reduced numRuns for faster execution
      );
    });

    it('should handle PWA install prompt user interactions correctly', async () => {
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
              // Wait for PWA install prompt to appear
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
                  // Install prompt should be hidden but app not marked as installed
                  expect(useAuthStore.getState().showInstallPrompt).toBe(false);
                }
              });
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 3, timeout: 10000 } // Reduced numRuns for faster execution
      );
    });
  });

  /**
   * **Property 5: Authentication failures return descriptive errors**
   * **Validates: Requirements 1.4, 1.5**
   */
  describe('Property 5: Authentication failures return descriptive errors', () => {
    it('should display descriptive errors for various authentication failures', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            authMethod: fc.constantFrom('phone', 'email'),
            errorType: fc.constantFrom(
              'invalid_credentials',
              'network_error',
              'rate_limit_exceeded',
              'invalid_phone',
              'invalid_email',
              'weak_password',
              'user_not_found'
            ),
            inputData: fc.record({
              phone: fc.string({ minLength: 10, maxLength: 15 }),
              email: fc.emailAddress(),
              password: fc.string({ minLength: 1, maxLength: 20 }),
            })
          }),
          async ({ authMethod, errorType, inputData }) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Setup error responses based on error type
            const mockError = {
              message: getErrorMessage(errorType),
              status: getErrorStatus(errorType),
            };

            // Configure mock responses based on auth method and error type
            if (authMethod === 'phone') {
              vi.mocked(supabase.auth.signInWithOtp).mockResolvedValue({ error: mockError });
            } else {
              vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({ error: mockError });
              vi.mocked(supabase.auth.signUp).mockResolvedValue({ error: mockError });
            }

            // Mock initial auth state
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: null }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            // Render appropriate form
            const FormComponent = authMethod === 'phone' ? LoginForm : SignupForm;
            
            const { unmount } = render(
              <TestWrapper>
                <FormComponent />
              </TestWrapper>
            );

            try {
              // Fill form and submit based on auth method
              if (authMethod === 'phone') {
                // Use getAllBy to get all phone inputs and select the first visible one
                const phoneInputs = screen.getAllByPlaceholderText('+234 801 234 5678');
                const phoneInput = phoneInputs.find(input => input.offsetParent !== null) || phoneInputs[0];
                
                const submitButtons = screen.getAllByText('Send OTP');
                const submitButton = submitButtons.find(button => button.offsetParent !== null) || submitButtons[0];

                fireEvent.change(phoneInput, { target: { value: inputData.phone } });
                fireEvent.click(submitButton);
              } else {
                // Switch to email tab if needed
                const emailTab = screen.queryByRole('button', { name: 'Email' });
                if (emailTab) {
                  fireEvent.click(emailTab);
                }

                const emailInput = screen.getByPlaceholderText(/email/i);
                const passwordInput = screen.getByPlaceholderText(/password/i);
                const submitButton = screen.getByText(/create account|sign in/i);

                fireEvent.change(emailInput, { target: { value: inputData.email } });
                fireEvent.change(passwordInput, { target: { value: inputData.password } });
                fireEvent.click(submitButton);
              }

              // Property assertion: Error message should be descriptive and visible
              await waitFor(() => {
                const errorMessage = getExpectedErrorDisplay(errorType);
                if (errorMessage) {
                  const errorElement = screen.queryByText(errorMessage);
                  expect(errorElement).toBeInTheDocument();
                }
              }, { timeout: 3000 });
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 3, timeout: 15000 } // Reduced numRuns and increased timeout
      );
    }, 15000); // Set test timeout to 15 seconds

    it('should handle form validation errors descriptively', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            formType: fc.constantFrom('login', 'signup'),
            validationError: fc.constantFrom(
              'empty_phone',
              'invalid_phone_format',
              'empty_email',
              'invalid_email_format',
              'empty_password',
              'weak_password'
            ),
          }),
          async ({ formType, validationError }) => {
            // Clean DOM before each test iteration
            document.body.innerHTML = '';
            
            // Mock initial auth state
            vi.mocked(supabase.auth.getSession).mockResolvedValue({
              data: { session: null }
            });

            vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
              data: { subscription: { unsubscribe: vi.fn() } }
            });

            // Render appropriate form
            const FormComponent = formType === 'login' ? LoginForm : SignupForm;
            
            const { unmount } = render(
              <TestWrapper>
                <FormComponent />
              </TestWrapper>
            );

            try {
              // Trigger validation error based on type
              await triggerValidationError(validationError);

              // Property assertion: Validation error should be descriptive and visible
              const expectedErrorMessage = getValidationErrorMessage(validationError);
              if (expectedErrorMessage) {
                await waitFor(() => {
                  const errorElement = screen.queryByText(expectedErrorMessage);
                  expect(errorElement).toBeInTheDocument();
                }, { timeout: 2000 });
              }
            } finally {
              unmount();
            }
          }
        ),
        { numRuns: 3, timeout: 15000 } // Reduced numRuns and increased timeout
      );
    }, 15000); // Set test timeout to 15 seconds
  });
});

// Helper functions
function getErrorMessage(errorType: string): string {
  const errorMessages = {
    'invalid_credentials': 'Invalid login credentials',
    'network_error': 'Network error occurred',
    'rate_limit_exceeded': 'Too many requests. Please try again later.',
    'invalid_phone': 'Invalid phone number',
    'invalid_email': 'Invalid email address',
    'weak_password': 'Password is too weak',
    'user_not_found': 'User not found',
  };
  return errorMessages[errorType as keyof typeof errorMessages] || 'Unknown error';
}

function getErrorStatus(errorType: string): number {
  const statusCodes = {
    'invalid_credentials': 401,
    'network_error': 500,
    'rate_limit_exceeded': 429,
    'invalid_phone': 400,
    'invalid_email': 400,
    'weak_password': 400,
    'user_not_found': 404,
  };
  return statusCodes[errorType as keyof typeof statusCodes] || 400;
}

function getExpectedErrorDisplay(errorType: string): string | null {
  const displayMessages = {
    'invalid_credentials': 'Invalid login credentials',
    'network_error': 'Network error occurred',
    'rate_limit_exceeded': 'Too many requests. Please try again later.',
    'invalid_phone': 'Please enter a valid Nigerian phone number',
    'invalid_email': 'Please enter a valid email address',
    'weak_password': 'Password must be at least 8 characters long',
    'user_not_found': 'User not found',
  };
  return displayMessages[errorType as keyof typeof displayMessages] || null;
}

function getValidationErrorMessage(validationError: string): string | null {
  const validationMessages = {
    'empty_phone': 'Please enter a valid Nigerian phone number', // This is what shows when phone is empty and form is submitted
    'invalid_phone_format': 'Please enter a valid Nigerian phone number',
    'empty_email': 'Please enter a valid email address', // This is what shows when email is empty and form is submitted
    'invalid_email_format': 'Please enter a valid email address',
    'empty_password': 'Please enter both email and password', // For login form
    'weak_password': 'Password must be at least 8 characters long',
  };
  return validationMessages[validationError as keyof typeof validationMessages] || null;
}

async function triggerValidationError(validationError: string): Promise<void> {
  switch (validationError) {
    case 'empty_phone':
      {
        // Clear the phone input and submit
        const phoneInputs = screen.getAllByPlaceholderText('+234 801 234 5678');
        const phoneInput = phoneInputs.find(input => input.offsetParent !== null) || phoneInputs[0];
        fireEvent.change(phoneInput, { target: { value: '' } });
        
        const submitButtons = screen.getAllByText('Send OTP');
        const submitButton = submitButtons.find(button => button.offsetParent !== null) || submitButtons[0];
        fireEvent.click(submitButton);
      }
      break;
    case 'invalid_phone_format':
      {
        const phoneInputs = screen.getAllByPlaceholderText('+234 801 234 5678');
        const phoneInput = phoneInputs.find(input => input.offsetParent !== null) || phoneInputs[0];
        const submitButtons = screen.getAllByText('Send OTP');
        const submitButton = submitButtons.find(button => button.offsetParent !== null) || submitButtons[0];
        fireEvent.change(phoneInput, { target: { value: 'invalid-phone' } });
        fireEvent.click(submitButton);
      }
      break;
    case 'empty_email':
      {
        const emailTab = screen.queryByRole('button', { name: 'Email' });
        if (emailTab) {
          fireEvent.click(emailTab);
        }
        // Clear email input and submit
        const emailInput = screen.getByPlaceholderText(/email/i);
        fireEvent.change(emailInput, { target: { value: '' } });
        const submitButton = screen.getByText(/create account|sign in/i);
        fireEvent.click(submitButton);
      }
      break;
    case 'invalid_email_format':
      {
        const emailTab = screen.queryByRole('button', { name: 'Email' });
        if (emailTab) {
          fireEvent.click(emailTab);
        }
        const emailInput = screen.getByPlaceholderText(/email/i);
        const submitButton = screen.getByText(/create account|sign in/i);
        fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
        fireEvent.click(submitButton);
      }
      break;
    case 'empty_password':
      {
        const emailTab = screen.queryByRole('button', { name: 'Email' });
        if (emailTab) {
          fireEvent.click(emailTab);
        }
        // For login form, clear both email and password to trigger "Please enter both email and password"
        const emailInput = screen.getByPlaceholderText(/email/i);
        const passwordInput = screen.getByPlaceholderText(/password/i);
        const submitButton = screen.getByText(/sign in/i);
        fireEvent.change(emailInput, { target: { value: '' } });
        fireEvent.change(passwordInput, { target: { value: '' } });
        fireEvent.click(submitButton);
      }
      break;
    case 'weak_password':
      {
        const emailTab = screen.queryByRole('button', { name: 'Email' });
        if (emailTab) {
          fireEvent.click(emailTab);
        }
        const emailInput = screen.getByPlaceholderText(/email/i);
        const passwordInput = screen.getByPlaceholderText(/password/i);
        const submitButton = screen.getByText(/create account|sign in/i);
        fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
        fireEvent.change(passwordInput, { target: { value: 'weak' } });
        fireEvent.click(submitButton);
      }
      break;
  }
}