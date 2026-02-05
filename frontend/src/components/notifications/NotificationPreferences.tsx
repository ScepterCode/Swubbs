import React, { useState } from 'react';
import { useNotificationStore } from '../../stores/notificationStore';
import { NotificationType } from '../../types/notifications';

interface NotificationPreferencesProps {
  isOpen: boolean;
  onClose: () => void;
}

const NotificationPreferences: React.FC<NotificationPreferencesProps> = ({ isOpen, onClose }) => {
  const { preferences, updatePreferences, resetPreferences } = useNotificationStore();
  const [localPreferences, setLocalPreferences] = useState(preferences);

  const notificationTypes: { type: NotificationType; label: string; description: string }[] = [
    {
      type: 'balance_change',
      label: 'Balance Changes',
      description: 'When your wallet balance increases or decreases',
    },
    {
      type: 'transaction_update',
      label: 'Transaction Updates',
      description: 'When transactions are completed, failed, or updated',
    },
    {
      type: 'escrow_update',
      label: 'Escrow Updates',
      description: 'When escrow status changes (released, expired, disputed)',
    },
    {
      type: 'referral_new',
      label: 'New Referrals',
      description: 'When someone joins using your referral code',
    },
    {
      type: 'commission_earned',
      label: 'Commission Earned',
      description: 'When you earn commissions from referrals',
    },
    {
      type: 'system',
      label: 'System Notifications',
      description: 'Important system updates and maintenance notices',
    },
    {
      type: 'success',
      label: 'Success Messages',
      description: 'Confirmation messages for successful actions',
    },
    {
      type: 'error',
      label: 'Error Messages',
      description: 'Error notifications and warnings',
    },
  ];

  const handleSave = () => {
    updatePreferences(localPreferences);
    onClose();
  };

  const handleReset = () => {
    resetPreferences();
    setLocalPreferences(preferences);
  };

  const handleTypeToggle = (type: NotificationType) => {
    const newEnabledTypes = localPreferences.enabledTypes.includes(type)
      ? localPreferences.enabledTypes.filter(t => t !== type)
      : [...localPreferences.enabledTypes, type];

    setLocalPreferences({
      ...localPreferences,
      enabledTypes: newEnabledTypes,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div className="absolute inset-0 bg-black bg-opacity-25" onClick={onClose} />
      
      <div className="absolute right-0 top-0 h-full w-full max-w-lg">
        <div className="h-full bg-white shadow-xl transform transition-transform duration-300 ease-in-out overflow-y-auto">
          {/* Header */}
          <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* General Settings */}
            <div>
              <h3 className="text-md font-medium text-gray-900 mb-4">General Settings</h3>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Toast Notifications</label>
                    <p className="text-xs text-gray-500">Show popup notifications</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localPreferences.enableToasts}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      enableToasts: e.target.checked,
                    })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Sound Notifications</label>
                    <p className="text-xs text-gray-500">Play sounds for notifications</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localPreferences.enableSounds}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      enableSounds: e.target.checked,
                    })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Push Notifications</label>
                    <p className="text-xs text-gray-500">Browser push notifications (when available)</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localPreferences.enablePush}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      enablePush: e.target.checked,
                    })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Toast Settings */}
            <div>
              <h3 className="text-md font-medium text-gray-900 mb-4">Toast Settings</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Auto-close delay (seconds)
                  </label>
                  <input
                    type="range"
                    min="3"
                    max="15"
                    step="1"
                    value={localPreferences.autoCloseDelay / 1000}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      autoCloseDelay: parseInt(e.target.value) * 1000,
                    })}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>3s</span>
                    <span>{localPreferences.autoCloseDelay / 1000}s</span>
                    <span>15s</span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Maximum toast notifications
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    step="1"
                    value={localPreferences.maxToastNotifications}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      maxToastNotifications: parseInt(e.target.value),
                    })}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>1</span>
                    <span>{localPreferences.maxToastNotifications}</span>
                    <span>10</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet Hours */}
            <div>
              <h3 className="text-md font-medium text-gray-900 mb-4">Quiet Hours</h3>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Enable Quiet Hours</label>
                    <p className="text-xs text-gray-500">Reduce notifications during specified hours</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localPreferences.quietHours.enabled}
                    onChange={(e) => setLocalPreferences({
                      ...localPreferences,
                      quietHours: {
                        ...localPreferences.quietHours,
                        enabled: e.target.checked,
                      },
                    })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </div>

                {localPreferences.quietHours.enabled && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={localPreferences.quietHours.startTime}
                        onChange={(e) => setLocalPreferences({
                          ...localPreferences,
                          quietHours: {
                            ...localPreferences.quietHours,
                            startTime: e.target.value,
                          },
                        })}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={localPreferences.quietHours.endTime}
                        onChange={(e) => setLocalPreferences({
                          ...localPreferences,
                          quietHours: {
                            ...localPreferences.quietHours,
                            endTime: e.target.value,
                          },
                        })}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Notification Types */}
            <div>
              <h3 className="text-md font-medium text-gray-900 mb-4">Notification Types</h3>
              
              <div className="space-y-3">
                {notificationTypes.map((item) => (
                  <div key={item.type} className="flex items-start space-x-3">
                    <input
                      type="checkbox"
                      checked={localPreferences.enabledTypes.includes(item.type)}
                      onChange={() => handleTypeToggle(item.type)}
                      className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <label className="text-sm font-medium text-gray-700">
                        {item.label}
                      </label>
                      <p className="text-xs text-gray-500 mt-1">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 px-6 py-4 bg-gray-50">
            <div className="flex justify-between space-x-3">
              <button
                onClick={handleReset}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Reset to Defaults
              </button>
              
              <div className="flex space-x-3">
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Cancel
                </button>
                
                <button
                  onClick={handleSave}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotificationPreferences;