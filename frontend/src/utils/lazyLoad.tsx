import React, { Suspense, lazy, ComponentType } from 'react';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

/**
 * Higher-order component for lazy loading with loading fallback
 */
export function withLazyLoading<T extends ComponentType<any>>(
  LazyComponent: React.LazyExoticComponent<T>,
  fallback?: React.ReactNode
) {
  return (props: React.ComponentProps<T>) => (
    <Suspense fallback={fallback || <PageLoadingSpinner />}>
      <LazyComponent {...props} />
    </Suspense>
  );
}

/**
 * Page loading spinner component
 */
const PageLoadingSpinner: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center">
    <LoadingSpinner size="lg" />
  </div>
);

/**
 * Hook for intelligent preloading based on user behavior
 */
export function useIntelligentPreload() {
  React.useEffect(() => {
    // Preload critical routes after initial load
    const preloadRoutes = () => {
      // Preload wallet page (most likely next destination)
      import('../pages/WalletPage');
      
      // Preload marketplace after a delay
      setTimeout(() => {
        import('../pages/MarketplacePage');
      }, 2000);
      
      // Preload other pages based on user role or behavior
      setTimeout(() => {
        import('../pages/ReferralPage');
        import('../pages/CryptoPage');
      }, 5000);
    };
    
    // Start preloading after initial render
    const timer = setTimeout(preloadRoutes, 1000);
    
    return () => clearTimeout(timer);
  }, []);
}

/**
 * Lazy load component with retry mechanism
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  retries = 3
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: Error | null = null;
    
    for (let i = 0; i < retries; i++) {
      try {
        return await componentImport();
      } catch (error) {
        lastError = error as Error;
        
        // Wait before retrying
        if (i < retries - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
        }
      }
    }
    
    throw lastError;
  });
}