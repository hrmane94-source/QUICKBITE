/**
 * S4 Push Notification Preparation (Architecture & Contracts Only)
 *
 * Milestone S4 intentionally DOES NOT install `expo-notifications`, request OS
 * notification permissions, generate placeholder Expo push tokens, or claim
 * push notifications are active or synced to a backend.
 *
 * This module defines the explicit capability boundary and the 8-step S5
 * integration roadmap so UI and state layers remain cleanly decoupled.
 */

export type PushPermissionStatus =
  | 'not-requested'
  | 'granted'
  | 'denied'
  | 'undetermined';

export interface PushCapabilityStatus {
  readonly isConfigured: boolean;
  readonly sdkPackageInstalled: boolean;
  readonly permissionStatus: PushPermissionStatus;
  readonly expoPushToken: string | null;
  readonly statusMessage: string;
}

export interface PushIntegrationStep {
  readonly step: number;
  readonly title: string;
  readonly milestone: 'S5';
  readonly details: string;
}

/**
 * 8-step roadmap required before live push notifications are enabled in S5.
 */
export const PUSH_NOTIFICATION_INTEGRATION_PLAN: readonly PushIntegrationStep[] = [
  {
    step: 1,
    title: 'Expo Notifications SDK 58 & Android Channel Config',
    milestone: 'S5',
    details:
      'Install `expo-notifications`, register the Expo config plugin in app.json, and configure high-priority Android notification channels for order status alerts.',
  },
  {
    step: 2,
    title: 'Post-Login Permission Request Flow',
    milestone: 'S5',
    details:
      'Prompt for OS notification permission only after student authentication and an in-app contextual explanation screen.',
  },
  {
    step: 3,
    title: 'Physical-Device Expo Push Token Fetch',
    milestone: 'S5',
    details:
      'Verify `Device.isDevice` via `expo-device` before calling `Notifications.getExpoPushTokenAsync` with the EAS projectId.',
  },
  {
    step: 4,
    title: 'Supabase Account Token Association',
    milestone: 'S5',
    details:
      'Securely upsert the student device Expo push token into Supabase with device metadata and clear it on sign-out.',
  },
  {
    step: 5,
    title: 'Supabase Notifications Table & Row-Level Security',
    milestone: 'S5',
    details:
      'Persist student notifications in PostgreSQL with strict RLS policies ensuring students can read and mark only their own alerts.',
  },
  {
    step: 6,
    title: 'Server-Side Order Transition Triggers',
    milestone: 'S5',
    details:
      'Dispatch notifications from Supabase Edge Functions or database webhooks whenever an order transitions (Placed, Accepted, Preparing, Ready, Completed, Cancelled/Rejected).',
  },
  {
    step: 7,
    title: 'Notification Tap Deep-Link Routing',
    milestone: 'S5',
    details:
      'Listen to notification response events and route safely to `/order-tracking?orderId=...` with fallback handling for expired or missing orders.',
  },
  {
    step: 8,
    title: 'Server-Enforced Notification Preferences',
    milestone: 'S5',
    details:
      'Persist `NotificationPreferences` per student account and filter push dispatch server-side according to each category toggle.',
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
  sdkPackageInstalled: false,
  permissionStatus: 'not-requested',
  expoPushToken: null,
  statusMessage:
    'Push notifications are not configured in this S4 prototype. Permissions have not been requested and no device push token is active (planned for S5).',
};

/**
 * Safe S4 stub adapter: never triggers OS permission prompts and never fabricates tokens.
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
    // No-op in S4 prototype until Supabase + Expo Push integration in S5.
  },
  async unregisterDevice(): Promise<void> {
    // No-op in S4 prototype until Supabase + Expo Push integration in S5.
  },
};

export const DEFAULT_PUSH_CAPABILITY_STATUS: PushCapabilityStatus =
  unconfiguredPushAdapter.getCapabilityStatus();
