/**
 * S5 Push Notification Preparation & Capability Boundary
 *
 * Database persistence & Realtime sync are active in S5:
 * - `public.notifications`, `public.notification_preferences`, and
 *   `public.device_push_tokens` tables + RLS policies are deployed in Supabase.
 * - Order transition triggers insert notifications server-side and stream
 *   them in-app via Supabase Realtime (`postgres_changes`).
 *
 * Native OS push delivery remains deferred until push provider setup:
 * - `expo-notifications` SDK is NOT installed yet (`sdkPackageInstalled: false`).
 * - Firebase/FCM `google-services.json` and APNs credentials are NOT configured.
 * - OS permissions are NOT requested and no fake Expo push tokens are generated.
 */

export type PushPermissionStatus =
  | 'not-requested'
  | 'granted'
  | 'denied'
  | 'undetermined';

export interface PushCapabilityStatus {
  readonly isConfigured: boolean;
  readonly schemaReady: boolean;
  readonly sdkPackageInstalled: boolean;
  readonly permissionStatus: PushPermissionStatus;
  readonly expoPushToken: string | null;
  readonly statusMessage: string;
}

export interface PushIntegrationStep {
  readonly step: number;
  readonly title: string;
  readonly milestone: 'S5';
  readonly status: 'deployed' | 'deferred';
  readonly details: string;
}

/**
 * 8-step roadmap tracking what is deployed in Supabase (S5) vs deferred for push credentials.
 */
export const PUSH_NOTIFICATION_INTEGRATION_PLAN: readonly PushIntegrationStep[] = [
  {
    step: 1,
    title: 'Supabase Notifications, Preferences & Push Token Schema',
    milestone: 'S5',
    status: 'deployed',
    details:
      'Deployed `public.notifications`, `public.notification_preferences`, and `public.device_push_tokens` in PostgreSQL with strict owner RLS policies.',
  },
  {
    step: 2,
    title: 'Server-Side Order Transition Triggers & Realtime Sync',
    milestone: 'S5',
    status: 'deployed',
    details:
      'Database RPC `insert_order_notification_if_enabled` emits notifications on order transitions and streams them live via Supabase Realtime.',
  },
  {
    step: 3,
    title: 'Server-Enforced Notification Preferences',
    milestone: 'S5',
    status: 'deployed',
    details:
      'Student preference toggles persist directly to `public.notification_preferences` and filter order alert creation server-side.',
  },
  {
    step: 4,
    title: 'Expo Notifications SDK & FCM/APNs Credentials',
    milestone: 'S5',
    status: 'deferred',
    details:
      'Install `expo-notifications`, add Firebase/FCM `google-services.json` and APNs credentials, and register Android high-priority notification channels.',
  },
  {
    step: 5,
    title: 'Post-Login Permission Request Flow',
    milestone: 'S5',
    status: 'deferred',
    details:
      'Prompt for OS notification permission only after student authentication and an in-app contextual explanation screen.',
  },
  {
    step: 6,
    title: 'Physical-Device Expo Push Token Fetch',
    milestone: 'S5',
    status: 'deferred',
    details:
      'Verify `Device.isDevice` via `expo-device` before calling `Notifications.getExpoPushTokenAsync` with the EAS projectId.',
  },
  {
    step: 7,
    title: 'Supabase `device_push_tokens` Registration',
    milestone: 'S5',
    status: 'deferred',
    details:
      'Upsert physical-device Expo push tokens into `public.device_push_tokens` on login and deactivate them on sign-out.',
  },
  {
    step: 8,
    title: 'Push Notification Tap Deep-Link Routing',
    milestone: 'S5',
    status: 'deferred',
    details:
      'Listen to background/cold-start notification responses and route safely to `/order-tracking?orderId=...`.',
  },
];

export interface PushNotificationAdapter {
  getCapabilityStatus(): PushCapabilityStatus;
  requestPermissions(): Promise<PushCapabilityStatus>;
  getExpoPushToken(): Promise<string | null>;
  registerDeviceWithBackend(studentId: string): Promise<void>;
  unregisterDevice(): Promise<void>;
}

const UNCONFIGURED_STATUS: PushCapabilityStatus = {
  isConfigured: false,
  schemaReady: true,
  sdkPackageInstalled: false,
  permissionStatus: 'not-requested',
  expoPushToken: null,
  statusMessage:
    'Live in-app alerts sync via Supabase Realtime. Device push delivery is deferred: public.device_push_tokens is deployed in Supabase, while expo-notifications and Firebase/FCM (google-services.json) / APNs credentials await provider setup.',
};

/**
 * Safe adapter: never triggers OS permission prompts and never fabricates push tokens
 * while `expo-notifications` and FCM/APNs credentials are deferred.
 */
export const unconfiguredPushAdapter: PushNotificationAdapter = {
  getCapabilityStatus(): PushCapabilityStatus {
    return UNCONFIGURED_STATUS;
  },
  async requestPermissions(): Promise<PushCapabilityStatus> {
    return UNCONFIGURED_STATUS;
  },
  async getExpoPushToken(): Promise<string | null> {
    return null;
  },
  async registerDeviceWithBackend(_studentId: string): Promise<void> {
    // Deferred until expo-notifications SDK + FCM/APNs credentials are configured.
  },
  async unregisterDevice(): Promise<void> {
    // Deferred until expo-notifications SDK + FCM/APNs credentials are configured.
  },
};

export const DEFAULT_PUSH_CAPABILITY_STATUS: PushCapabilityStatus =
  unconfiguredPushAdapter.getCapabilityStatus();
