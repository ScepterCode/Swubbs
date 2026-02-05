import React from 'react';
import { Shield, CheckCircle, XCircle, AlertTriangle, Clock } from 'lucide-react';

interface EscrowStatusIndicatorProps {
  status: 'locked' | 'released' | 'expired' | 'disputed';
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  expiresAt?: string;
}

export const EscrowStatusIndicator: React.FC<EscrowStatusIndicatorProps> = ({
  status,
  size = 'md',
  showText = true,
  expiresAt,
}) => {
  const getStatusConfig = () => {
    switch (status) {
      case 'locked':
        return {
          icon: Shield,
          color: 'text-blue-500',
          bgColor: 'bg-blue-100',
          text: 'Escrow Protected',
          description: 'Payment secured until delivery confirmed',
        };
      case 'released':
        return {
          icon: CheckCircle,
          color: 'text-green-500',
          bgColor: 'bg-green-100',
          text: 'Payment Released',
          description: 'Transaction completed successfully',
        };
      case 'expired':
        return {
          icon: XCircle,
          color: 'text-red-500',
          bgColor: 'bg-red-100',
          text: 'Escrow Expired',
          description: 'Payment returned to buyer',
        };
      case 'disputed':
        return {
          icon: AlertTriangle,
          color: 'text-yellow-500',
          bgColor: 'bg-yellow-100',
          text: 'Under Dispute',
          description: 'Admin review required',
        };
      default:
        return {
          icon: Clock,
          color: 'text-gray-500',
          bgColor: 'bg-gray-100',
          text: 'Unknown Status',
          description: '',
        };
    }
  };

  const getSizeClasses = () => {
    switch (size) {
      case 'sm':
        return {
          icon: 'w-4 h-4',
          container: 'px-2 py-1',
          text: 'text-xs',
        };
      case 'lg':
        return {
          icon: 'w-6 h-6',
          container: 'px-4 py-2',
          text: 'text-base',
        };
      default:
        return {
          icon: 'w-5 h-5',
          container: 'px-3 py-1.5',
          text: 'text-sm',
        };
    }
  };

  const config = getStatusConfig();
  const sizeClasses = getSizeClasses();
  const Icon = config.icon;

  const getTimeRemaining = () => {
    if (status !== 'locked' || !expiresAt) return null;

    const now = new Date();
    const expires = new Date(expiresAt);
    const diff = expires.getTime() - now.getTime();

    if (diff <= 0) return 'Expired';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) {
      return `${days}d ${hours}h left`;
    } else if (hours > 0) {
      return `${hours}h left`;
    } else {
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      return `${minutes}m left`;
    }
  };

  const timeRemaining = getTimeRemaining();

  if (!showText) {
    return (
      <div className={`inline-flex items-center justify-center rounded-full ${config.bgColor} ${sizeClasses.container}`}>
        <Icon className={`${config.color} ${sizeClasses.icon}`} />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center space-x-2 rounded-full ${config.bgColor} ${sizeClasses.container}`}>
      <Icon className={`${config.color} ${sizeClasses.icon}`} />
      <div className="flex flex-col">
        <span className={`font-medium ${config.color} ${sizeClasses.text}`}>
          {config.text}
        </span>
        {timeRemaining && status === 'locked' && (
          <span className={`text-gray-600 ${size === 'sm' ? 'text-xs' : 'text-xs'}`}>
            {timeRemaining}
          </span>
        )}
      </div>
    </div>
  );
};

// Progress indicator for escrow stages
export const EscrowProgressIndicator: React.FC<{
  status: 'locked' | 'released' | 'expired' | 'disputed';
}> = ({ status }) => {
  const stages = [
    { key: 'created', label: 'Created', completed: true },
    { key: 'locked', label: 'Funds Locked', completed: true },
    { 
      key: 'delivered', 
      label: 'Item Delivered', 
      completed: status === 'released' || status === 'expired' || status === 'disputed'
    },
    { 
      key: 'released', 
      label: 'Payment Released', 
      completed: status === 'released'
    },
  ];

  // Handle special cases
  if (status === 'expired') {
    stages[3] = { key: 'expired', label: 'Funds Returned', completed: true };
  } else if (status === 'disputed') {
    stages[3] = { key: 'disputed', label: 'Under Dispute', completed: true };
  }

  return (
    <div className="flex items-center space-x-2">
      {stages.map((stage, index) => (
        <React.Fragment key={stage.key}>
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                stage.completed
                  ? status === 'expired'
                    ? 'bg-red-500 text-white'
                    : status === 'disputed'
                    ? 'bg-yellow-500 text-white'
                    : 'bg-green-500 text-white'
                  : 'bg-gray-200 text-gray-500'
              }`}
            >
              {index + 1}
            </div>
            <span className={`text-xs mt-1 text-center ${
              stage.completed ? 'text-gray-900' : 'text-gray-500'
            }`}>
              {stage.label}
            </span>
          </div>
          {index < stages.length - 1 && (
            <div
              className={`flex-1 h-0.5 ${
                (stages[index + 1]?.completed) ? 'bg-green-500' : 'bg-gray-200'
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};