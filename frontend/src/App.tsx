import React, { lazy } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { queryClient } from './services/queryClient';
import { AuthProvider } from './contexts/AuthContext';
import { AuthContainer, ProtectedRoute } from './components/auth';
import { PWAUpdatePrompt, PWAInstallBanner, OfflineIndicator } from './components/pwa';
import { withLazyLoading, useIntelligentPreload } from './utils/lazyLoad';
import Home from './pages/Home';
import './App.css';

// Lazy load non-critical pages with optimized loading
const WalletPage = withLazyLoading(lazy(() => import('./pages/WalletPage')));
const MarketplacePage = withLazyLoading(lazy(() => import('./pages/MarketplacePage')));
const ReferralPage = withLazyLoading(lazy(() => import('./pages/ReferralPage')));
const CryptoPage = withLazyLoading(lazy(() => import('./pages/CryptoPage')));

// Import auth components for standalone routes
import { EmailVerification } from './components/auth/EmailVerification';
import { ResetPassword } from './components/auth/ResetPassword';

function AppContent() {
  // Use intelligent preloading for better UX
  useIntelligentPreload();

  return (
    <div className="App">
      {/* PWA Components */}
      <PWAInstallBanner />
      <PWAUpdatePrompt />
      
      <Routes>
        {/* Public routes */}
        <Route path="/auth" element={<AuthContainer onAuthSuccess={() => window.location.href = '/'} />} />
        <Route path="/verify-email" element={<EmailVerification />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        
        {/* Protected routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <div>
                <OfflineIndicator />
                <Home />
              </div>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/wallet"
          element={
            <ProtectedRoute>
              <div>
                <OfflineIndicator />
                <WalletPage />
              </div>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/marketplace"
          element={
            <ProtectedRoute>
              <div>
                <OfflineIndicator />
                <MarketplacePage />
              </div>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/referrals"
          element={
            <ProtectedRoute>
              <div>
                <OfflineIndicator />
                <ReferralPage />
              </div>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/crypto"
          element={
            <ProtectedRoute>
              <div>
                <OfflineIndicator />
                <CryptoPage />
              </div>
            </ProtectedRoute>
          }
        />
        
        {/* Redirect unknown routes to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <AppContent />
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
