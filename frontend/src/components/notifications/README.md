# Notification System

This directory contains the complete real-time notification system for the Swubs app.

## Components

### Core Components

- **NotificationManager**: Central component that manages all notification functionality. Should be placed at the root level of the app.
- **ToastContainer**: Displays toast notifications in the top-right corner.
- **NotificationCenter**: Full-screen notification panel with history and filtering.
- **NotificationBell**: Header component with notification bell icon and unread count.
- **ConnectionStatusIndicator**: Shows real-time connection status and queued notifications.
- **NotificationPreferences**: Settings panel for notification preferences.

### Individual Components

- **ToastNotification**: Individual toast notification component.

## Services

- **notificationService**: Handles Supabase real-time subscriptions and connection management.
- **notificationStore**: Zustand store for notification state management.

## Usage

### 1. Add NotificationManager to your app root

```tsx
// App.tsx
import { NotificationManager } from './components/notifications';

function App() {
  return (
    <div className="App">
      {/* Your app content */}
      
      {/* Add at the end, before closing div */}
      <NotificationManager />
    </div>
  );
}
```

### 2. Add NotificationBell to your header

```tsx
// Header.tsx
import { NotificationBell } from './components/notifications';

function Header() {
  return (
    <header className="flex items-center justify-between p-4">
      <h1>Swubs</h1>
      
      <div className="flex items-center space-x-4">
        <NotificationBell />
        {/* Other header items */}
      </div>
    </header>
  );
}
```

### 3. Manual notification creation (optional)

```tsx
import { useNotificationStore } from '../stores/notificationStore';

function SomeComponent() {
  const { addNotification } = useNotificationStore();
  
  const handleAction = () => {
    addNotification({
      id: `manual-${Date.now()}`,
      type: 'success',
      title: 'Action Completed',
      message: 'Your action was completed successfully',
      timestamp: Date.now(),
      isRead: false,
      priority: 'medium',
      autoClose: true,
      duration: 5000,
    });
  };
  
  return <button onClick={handleAction}>Test Notification</button>;
}
```

## Features

### Real-time Subscriptions

The system automatically subscribes to the following Supabase tables:
- `balances` - Balance changes
- `transactions` - Transaction updates
- `escrows` - Escrow status changes
- `referrals` - New referrals
- `commissions` - Commission earnings

### Connection Management

- Automatic reconnection with exponential backoff
- Connection status indicators
- Offline notification queuing
- Manual reconnection option

### Notification Types

- `balance_change` - Wallet balance updates
- `transaction_update` - Transaction status changes
- `escrow_update` - Escrow status changes
- `referral_new` - New referral signups
- `commission_earned` - Commission earnings
- `success` - Success messages
- `error` - Error messages
- `warning` - Warning messages
- `info` - Information messages
- `system` - System notifications

### User Preferences

Users can customize:
- Enable/disable toast notifications
- Enable/disable sound notifications
- Auto-close delay (3-15 seconds)
- Maximum toast notifications (1-10)
- Quiet hours (time range)
- Notification types to receive

### Offline Support

- Notifications are queued when offline
- Automatic processing when connection is restored
- Visual indicators for offline state
- Cached notification history

## Styling

The components use Tailwind CSS classes and are designed to be responsive and accessible. They follow the app's design system with:

- Consistent color schemes for different notification types
- Smooth animations and transitions
- Mobile-friendly responsive design
- Accessibility features (ARIA labels, keyboard navigation)

## Testing

The notification system can be tested by:

1. Creating manual notifications via the store
2. Triggering real database changes (transfers, escrow updates, etc.)
3. Testing offline/online scenarios
4. Adjusting notification preferences

## Performance

- Efficient real-time subscriptions with proper cleanup
- Notification history limits to prevent memory issues
- Lazy loading of notification components
- Optimized re-renders with proper dependency arrays