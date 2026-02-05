import React from 'react';
import { MarketplaceDashboard } from '../components/marketplace/MarketplaceDashboard';
import { ErrorBoundary } from '../components/common/ErrorBoundary';

const MarketplacePage: React.FC = () => {
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <MarketplaceDashboard />
      </div>
    </ErrorBoundary>
  );
};

export default MarketplacePage;