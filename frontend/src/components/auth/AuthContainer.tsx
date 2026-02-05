import React, { useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useAuthStore } from '../../stores/authStore';
import { LoginForm } from './LoginForm';
import { SignupForm } from './SignupForm';
import { EnhancedSignupForm } from './EnhancedSignupForm';
import { OtpForm } from './OtpForm';
import { EmailVerification } from './EmailVerification';
import { ForgotPassword } from './ForgotPassword';
import { ResetPassword } from './ResetPassword';
import { PWAInstallPrompt } from './PWAInstallPrompt';

// PWA Install Prompt Event interface
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AuthContainerProps {
  onAuthSuccess?: () => void;
}

export const AuthContainer: React.FC<AuthContainerProps> = ({ onAuthSuccess }) => {
  const { user, loading } = useAuth();
  const {
    authStep,
    setAuthStep,
    resetAuthState,
    showInstallPrompt,
    setShowInstallPrompt,
    deferredPrompt,
    setDeferredPrompt,
  } = useAuthStore();

  // Handle PWA install prompt
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      
      // Save the event so it can be triggered later
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      
      // Show install prompt after successful authentication
      if (user) {
        setShowInstallPrompt(true);
      }
    };

    const handleAppInstalled = () => {
      console.log('PWA was installed');
      setShowInstallPrompt(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [user, setDeferredPrompt, setShowInstallPrompt]);

  // Show PWA install prompt after successful authentication
  useEffect(() => {
    if (user && deferredPrompt && !showInstallPrompt) {
      // Delay showing the prompt to avoid overwhelming the user
      const timer = setTimeout(() => {
        setShowInstallPrompt(true);
      }, 2000);

      return () => clearTimeout(timer);
    }
  }, [user, deferredPrompt, showInstallPrompt, setShowInstallPrompt]);

  // Handle successful authentication
  const handleAuthSuccess = () => {
    setAuthStep('complete');
    onAuthSuccess?.();
  };

  // Reset auth state when component unmounts
  useEffect(() => {
    return () => {
      if (!user) {
        resetAuthState();
      }
    };
  }, [user, resetAuthState]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // If user is authenticated and we should show PWA prompt
  if (user && showInstallPrompt && deferredPrompt) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <PWAInstallPrompt onComplete={onAuthSuccess} />
      </div>
    );
  }

  // If user is authenticated but no PWA prompt needed
  if (user) {
    onAuthSuccess?.();
    return null;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md">
        {authStep === 'login' && <LoginForm onSuccess={handleAuthSuccess} />}
        {authStep === 'signup' && <EnhancedSignupForm onSuccess={handleAuthSuccess} />}
        {authStep === 'otp' && <OtpForm onSuccess={handleAuthSuccess} />}
        {authStep === 'email-verification' && (
          <div className="bg-white rounded-lg shadow-md p-6 text-center">
            <div className="mb-4">
              <div className="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Check Your Email</h2>
            <p className="text-gray-600 mb-4">
              We've sent you a verification link. Please check your email and click the link to verify your account.
            </p>
            <p className="text-sm text-gray-500">
              Didn't receive the email? Check your spam folder or{' '}
              <button
                onClick={() => setAuthStep('signup')}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                try again
              </button>
            </p>
          </div>
        )}
        {authStep === 'forgot-password' && <ForgotPassword />}
        {authStep === 'reset-password' && <ResetPassword />}
        {authStep === 'complete' && (
          <div className="bg-white rounded-lg shadow-md p-6 text-center">
            <div className="mb-4">
              <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Welcome to Swubs!</h2>
            <p className="text-gray-600 mb-4">Your account has been successfully created.</p>
            <button
              onClick={onAuthSuccess}
              className="bg-blue-600 text-white py-2 px-6 rounded-md hover:bg-blue-700 transition-colors"
            >
              Get Started
            </button>
          </div>
        )}
      </div>
    </div>
  );
};