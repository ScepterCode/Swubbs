import React from 'react';
import { ReferralDashboard } from '../components/referral/ReferralDashboard';
import { ErrorBoundary } from '../components/common/ErrorBoundary';

const ReferralPage: React.FC = () => {
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <ReferralDashboard />
      </div>
    </ErrorBoundary>
  );
};

export default ReferralPage;