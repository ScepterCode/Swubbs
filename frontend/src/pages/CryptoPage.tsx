import React from 'react';
import { CryptoDashboard } from '../components/crypto/CryptoDashboard';
import { ErrorBoundary } from '../components/common/ErrorBoundary';

const CryptoPage: React.FC = () => {
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <CryptoDashboard />
      </div>
    </ErrorBoundary>
  );
};

export default CryptoPage;