import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// PWA Install Prompt Event interface
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  showInstallPrompt: boolean;
  isInstalled: boolean;
}

interface AuthStore extends PWAInstallState {
  // PWA Install actions
  setDeferredPrompt: (prompt: BeforeInstallPromptEvent | null) => void;
  setShowInstallPrompt: (show: boolean) => void;
  setIsInstalled: (installed: boolean) => void;
  installPWA: () => Promise<void>;
  
  // Auth UI state
  authStep: 'login' | 'signup' | 'otp' | 'complete' | 'email-verification' | 'forgot-password' | 'reset-password';
  setAuthStep: (step: 'login' | 'signup' | 'otp' | 'complete' | 'email-verification' | 'forgot-password' | 'reset-password') => void;
  
  // Form state
  phoneNumber: string;
  setPhoneNumber: (phone: string) => void;
  
  // User state
  user: any | null;
  setUser: (user: any | null) => void;
  
  // Error handling
  authError: string | null;
  setAuthError: (error: string | null) => void;
  
  // Loading states
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  
  // Reset auth state
  resetAuthState: () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      // PWA Install state
      deferredPrompt: null,
      showInstallPrompt: false,
      isInstalled: false,
      
      // Auth state
      authStep: 'login',
      phoneNumber: '',
      user: null,
      authError: null,
      isLoading: false,
      
      // PWA Install actions
      setDeferredPrompt: (prompt) => set({ deferredPrompt: prompt }),
      
      setShowInstallPrompt: (show) => set({ showInstallPrompt: show }),
      
      setIsInstalled: (installed) => set({ 
        isInstalled: installed,
        showInstallPrompt: false,
        deferredPrompt: null 
      }),
      
      installPWA: async () => {
        const { deferredPrompt } = get();
        
        if (!deferredPrompt) {
          console.log('No deferred prompt available');
          return;
        }
        
        try {
          // Show the install prompt
          deferredPrompt.prompt();
          
          // Wait for the user to respond to the prompt
          const { outcome } = await deferredPrompt.userChoice;
          
          if (outcome === 'accepted') {
            console.log('User accepted the PWA install prompt');
            set({ 
              isInstalled: true,
              showInstallPrompt: false,
              deferredPrompt: null 
            });
          } else {
            console.log('User dismissed the PWA install prompt');
            set({ showInstallPrompt: false });
          }
          
          // Clear the deferred prompt
          set({ deferredPrompt: null });
        } catch (error) {
          console.error('Error installing PWA:', error);
        }
      },
      
      // Auth actions
      setAuthStep: (step) => set({ authStep: step }),
      
      setPhoneNumber: (phone) => set({ phoneNumber: phone }),
      
      setUser: (user) => set({ user }),
      
      setAuthError: (error) => set({ authError: error }),
      
      setIsLoading: (loading) => set({ isLoading: loading }),
      
      resetAuthState: () => set({
        authStep: 'login',
        phoneNumber: '',
        user: null,
        authError: null,
        isLoading: false,
      }),
    }),
    {
      name: 'auth-store',
      partialize: (state) => ({
        isInstalled: state.isInstalled,
        phoneNumber: state.phoneNumber,
      }),
    }
  )
);