import React, { useEffect, useState } from 'react';
import { Commission } from '../../types';

interface CommissionNotificationProps {
  commission: Commission;
  onClose: () => void;
  autoClose?: boolean;
  duration?: number;
}

const CommissionNotification: React.FC<CommissionNotificationProps> = ({
  commission,
  onClose,
  autoClose = true,
  duration = 5000,
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    // Trigger entrance animation
    setTimeout(() => setIsAnimating(true), 100);

    if (autoClose) {
      const timer = setTimeout(() => {
        handleClose();
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [autoClose, duration]);

  const handleClose = () => {
    setIsAnimating(false);
    setTimeout(() => {
      setIsVisible(false);
      onClose();
    }, 300);
  };

  const getLevelColor = (level: number) => {
    switch (level) {
      case 1:
        return 'bg-green-500';
      case 2:
        return 'bg-blue-500';
      case 3:
        return 'bg-purple-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getLevelLabel = (level: number) => {
    switch (level) {
      case 1:
        return 'Level 1 (5%)';
      case 2:
        return 'Level 2 (3%)';
      case 3:
        return 'Level 3 (2%)';
      default:
        return `Level ${level}`;
    }
  };

  if (!isVisible) return null;

  return (
    <div
      className={`fixed top-4 right-4 z-50 transform transition-all duration-300 ${
        isAnimating ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
      }`}
    >
      <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-4 max-w-sm">
        <div className="flex items-start space-x-3">
          {/* Icon */}
          <div className={`p-2 rounded-full ${getLevelColor(commission.level)}`}>
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
            </svg>
          </div>

          {/* Content */}
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900">
                Commission Earned!
              </h4>
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="mt-1">
              <div className="text-lg font-bold text-green-600">
                +₦{commission.amount.toFixed(2)}
              </div>
              <div className="text-xs text-gray-600">
                {getLevelLabel(commission.level)} commission
              </div>
            </div>

            <div className="mt-2 text-xs text-gray-500">
              From referral transaction
            </div>
          </div>
        </div>

        {/* Progress bar for auto-close */}
        {autoClose && (
          <div className="mt-3 w-full bg-gray-200 rounded-full h-1">
            <div
              className={`h-1 rounded-full ${getLevelColor(commission.level)} transition-all ease-linear`}
              style={{
                width: '100%',
                animation: `shrink ${duration}ms linear`,
              }}
            ></div>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes shrink {
          from {
            width: 100%;
          }
          to {
            width: 0%;
          }
        }
      `}</style>
    </div>
  );
};

export default CommissionNotification;