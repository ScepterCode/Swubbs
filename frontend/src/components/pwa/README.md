# PWA Components

This directory contains Progressive Web App (PWA) components for the Swubs application.

## Components

### PWAUpdatePrompt
- Shows a notification when a new version of the app is available
- Allows users to update to the latest version
- Automatically dismissible

### PWAInstallBanner
- Displays a banner prompting users to install the app
- Shows benefits of installation (offline access, faster loading, etc.)
- Can be dismissed by the user

### OfflineIndicator
- Shows when the app is offline
- Displays last online time
- Provides connection status indicator

## PWA Features Implemented

### 1. Web App Manifest
- Comprehensive manifest with app metadata
- Multiple icon sizes (192x192, 512x512)
- App shortcuts for quick actions
- Proper display mode and orientation settings

### 2. Service Worker
- Automatic registration and updates
- Resource caching for offline functionality
- Network-first strategy for API calls
- Cache-first strategy for static assets

### 3. Install Prompt Handling
- Captures beforeinstallprompt event
- Provides custom install UI
- Tracks installation state

### 4. Offline Support
- Detects online/offline status
- Caches essential resources
- Shows offline indicators
- Queues actions for when connection returns

### 5. Background Sync (Planned)
- Queues failed requests for retry
- Syncs data when connection is restored
- Handles offline transactions

### 6. Push Notifications (Planned)
- Service worker ready for push notifications
- VAPID key configuration
- Notification permission handling

## Usage

The PWA components are automatically integrated into the main App component:

```tsx
import { PWAUpdatePrompt, PWAInstallBanner, OfflineIndicator } from './components/pwa';

function App() {
  return (
    <div className="App">
      <PWAInstallBanner />
      <PWAUpdatePrompt />
      <OfflineIndicator />
      {/* Rest of app */}
    </div>
  );
}
```

## Testing

A test page is available at `/pwa-test.html` to verify PWA functionality:
- Service worker registration
- Install prompt availability
- Offline support
- Notification permissions

## Configuration

PWA settings are configured in `vite.config.ts`:
- Manifest generation
- Service worker configuration
- Caching strategies
- Runtime caching rules

## Browser Support

The PWA features work in modern browsers that support:
- Service Workers
- Web App Manifest
- beforeinstallprompt event (Chrome, Edge)
- Background Sync (Chrome, Edge)
- Push Notifications (Chrome, Firefox, Edge)

## Files Structure

```
src/components/pwa/
├── README.md
├── index.ts
├── PWAUpdatePrompt.tsx
├── PWAInstallBanner.tsx
└── OfflineIndicator.tsx

src/services/
├── pwaService.ts

src/stores/
├── pwaStore.ts

public/
├── pwa-test.html
├── browserconfig.xml
├── robots.txt
└── manifest.json (generated)
```