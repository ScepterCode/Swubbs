import React from 'react';
import { WalletDashboard } from '../components/wallet/WalletDashboard';
import { ErrorBoundary } from '../components/common/ErrorBoundary';

const WalletPage: React.FC = () => {
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <WalletDashboard />
      </div>
    </ErrorBoundary>
  );
};

export default WalletPage;