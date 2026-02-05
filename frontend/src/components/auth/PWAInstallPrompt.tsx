import React from 'react';
import { usePWAStore } from '../../stores/pwaStore';
import { Download, Wifi, Zap, Bell, Smartphone } from 'lucide-react';

interface PWAInstallPromptProps {
  onComplete?: (() => void) | undefined;
}

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({ onComplete }) => {
  const { installApp, dismissInstallPrompt, isInstallable } = usePWAStore();

  const handleInstall = async () => {
    const success = await installApp();
    if (success) {
      onComplete?.();
    }
  };

  const handleSkip = () => {
    dismissInstallPrompt();
    onComplete?.();
  };

  if (!isInstallable) {
    return null;
  }

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white rounded-lg shadow-lg p-6 text-center border border-gray-100">
        {/* App Icon */}
        <div className="mb-6">
          <div className="mx-auto w-20 h-20 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl flex items-center justify-center shadow-lg">
            <svg
              className="w-10 h-10 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-gray-800 mb-2">Install Swubs</h2>
        
        <p className="text-gray-600 mb-6">
          Install Swubs on your device for the best experience. Access your wallet, 
          make transfers, and shop the marketplace - all from your home screen.
        </p>

        {/* Benefits */}
        <div className="text-left mb-6 space-y-3">
          <div className="flex items-center">
            <Wifi className="w-4 h-4 text-blue-600 mr-3" />
            <span className="text-sm text-gray-700">Works offline</span>
          </div>
          <div className="flex items-center">
            <Zap className="w-4 h-4 text-blue-600 mr-3" />
            <span className="text-sm text-gray-700">Faster loading</span>
          </div>
          <div className="flex items-center">
            <Bell className="w-4 h-4 text-blue-600 mr-3" />
            <span className="text-sm text-gray-700">Push notifications</span>
          </div>
          <div className="flex items-center">
            <Smartphone className="w-4 h-4 text-blue-600 mr-3" />
            <span className="text-sm text-gray-700">Native app experience</span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="space-y-3">
          <button
            onClick={handleInstall}
            className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white py-3 px-4 rounded-lg hover:from-blue-700 hover:to-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-all duration-200 font-medium flex items-center justify-center gap-2 shadow-md"
          >
            <Download className="w-4 h-4" />
            Install App
          </button>
          
          <button
            onClick={handleSkip}
            className="w-full text-gray-600 py-2 px-4 rounded-lg hover:text-gray-800 hover:bg-gray-50 transition-colors"
          >
            Maybe later
          </button>
        </div>

        {/* Small print */}
        <p className="text-xs text-gray-500 mt-4">
          You can always install the app later from your browser menu
        </p>
      </div>
    </div>
  );
};