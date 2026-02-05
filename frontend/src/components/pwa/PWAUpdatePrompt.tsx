import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export const PWAUpdatePrompt: React.FC = () => {
  const [showUpdatePrompt, setShowUpdatePrompt] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });

      navigator.serviceWorker.ready.then((registration) => {
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setWaitingWorker(newWorker);
                setShowUpdatePrompt(true);
              }
            });
          }
        });
      });
    }
  }, []);

  const handleUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      setShowUpdatePrompt(false);
    }
  };

  const handleDismiss = () => {
    setShowUpdatePrompt(false);
  };

  return (
    <Modal
      isOpen={showUpdatePrompt}
      onClose={handleDismiss}
      title="App Update Available"
      size="sm"
    >
      <div className="text-center">
        <div className="mb-4">
          <RefreshCw className="mx-auto h-12 w-12 text-blue-500" />
        </div>
        
        <p className="text-gray-600 mb-6">
          A new version of Swubs is available. Update now to get the latest features and improvements.
        </p>
        
        <div className="flex space-x-3">
          <Button
            onClick={handleUpdate}
            className="flex-1"
            icon={<RefreshCw size={16} />}
          >
            Update Now
          </Button>
          
          <Button
            variant="outline"
            onClick={handleDismiss}
            className="flex-1"
          >
            Later
          </Button>
        </div>
      </div>
    </Modal>
  );
};