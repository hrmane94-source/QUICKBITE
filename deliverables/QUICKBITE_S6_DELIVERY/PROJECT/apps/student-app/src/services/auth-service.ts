import type { Database, Student, VerificationStatus } from '@quickbite/shared';
import type { User } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type AvatarColorId = 'mint' | 'ivory' | 'teal' | 'coral';

export type AuthStatus =
  | 'unauthenticated'
  | 'restoring'
  | 'authenticated';

export type AuthFailureCode =
  | 'BACKEND_NOT_CONNECTED'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_CONFIRMED'
  | 'EMAIL_CONFIRMATION_REQUIRED'
  | 'EMAIL_EXISTS'
  | 'INVALID_RECOVERY_LINK'
  | 'ACCOUNT_DELETED'
  | 'ACTIVE_ORDERS_EXIST'
  | 'UNAUTHORIZED'
  | 'NETWORK_ERROR'
  | 'AUTH_ERROR';

export interface AuthServiceFailure {
  readonly ok: false;
  readonly code: AuthFailureCode;
  readonly message: string;
}

export interface AuthServiceSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export type AuthServiceResult<T> =
  | AuthServiceSuccess<T>
  | AuthServiceFailure;

export interface SignInPayload {
  email: string;
  password: string;
  rememberSession: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  collegeId: string;
}

export interface PasswordResetPayload {
  newPassword: string;
  recoveryToken?: string;
  accessToken?: string;
  refreshToken?: string;
  code?: string;
}

export interface UpdateProfilePayload {
  displayName: string;
  collegeId?: string | null;
  avatarColorId?: AvatarColorId;
}

export interface StudentSessionProfile {
  readonly student: Student;
  readonly selectedCollegeId: string | null;
  readonly avatarColorId: AvatarColorId;
}

export interface StudentAuthService {
  getSession(): Promise<AuthServiceResult<StudentSessionProfile | null>>;
  getProfileForUser(
    authUser: User
  ): Promise<AuthServiceResult<StudentSessionProfile>>;
  signIn(payload: SignInPayload): Promise<AuthServiceResult<StudentSessionProfile>>;
  register(
    payload: RegisterPayload
  ): Promise<AuthServiceResult<StudentSessionProfile>>;
  resendConfirmationEmail(email: string): Promise<AuthServiceResult<void>>;
  requestPasswordRecovery(email: string): Promise<AuthServiceResult<void>>;
  completePasswordReset(
    payload: PasswordResetPayload
  ): Promise<AuthServiceResult<void>>;
  updateProfile(
    payload: UpdateProfilePayload
  ): Promise<AuthServiceResult<StudentSessionProfile>>;
  signOut(): Promise<AuthServiceResult<void>>;
  requestAccountDeletion(): Promise<AuthServiceResult<string>>;
}

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

const VALID_AVATAR_COLORS: readonly AvatarColorId[] = [
  'mint',
  'ivory',
  'teal',
  'coral',
];

const VALID_VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  'not_started',
  'pending',
  'verified',
  'rejected',
  'manual_review',
];

function normalizeAvatarColorId(raw: string | null | undefined): AvatarColorId {
  if (raw && VALID_AVATAR_COLORS.includes(raw as AvatarColorId)) {
    return raw as AvatarColorId;
  }
  return 'mint';
}

function normalizeVerificationStatus(
  raw: string | null | undefined
): VerificationStatus {
  if (
    raw &&
    VALID_VERIFICATION_STATUSES.includes(raw as VerificationStatus)
  ) {
    return raw as VerificationStatus;
  }
  return 'not_started';
}

function mapProfileRowToSession(
  row: ProfileRow,
  authUser?: User
): StudentSessionProfile {
  const selectedCollegeId = row.selected_college_id ?? null;
  return {
    student: {
      id: row.id,
      authUserId: row.id,
      collegeId: selectedCollegeId ?? '',
      displayName: row.display_name,
      email: row.email ?? authUser?.email ?? undefined,
      phoneNumber: row.phone_number ?? undefined,
      verificationStatus: normalizeVerificationStatus(row.verification_status),
    },
    selectedCollegeId,
    avatarColorId: normalizeAvatarColorId(row.avatar_color_id),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapAuthErrorMessage(
  err: { message?: string; status?: number } | null | undefined,
  fallbackMessage: string
): { code: AuthFailureCode; message: string } {
  const rawMessage = err?.message?.trim() ?? '';
  const lower = rawMessage.toLowerCase();

  if (lower.includes('email not confirmed')) {
    return {
      code: 'EMAIL_NOT_CONFIRMED',
      message:
        'Your email address has not been verified yet. Please check your inbox or resend the verification email.',
    };
  }
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return {
      code: 'INVALID_CREDENTIALS',
      message:
        'Incorrect email or password. Please check your details and try again.',
    };
  }
  if (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('user_already_exists')
  ) {
    return {
      code: 'EMAIL_EXISTS',
      message:
        'An account with this email already exists. Please sign in instead.',
    };
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many') ||
    err?.status === 429
  ) {
    return {
      code: 'AUTH_ERROR',
      message:
        'Too many verification requests right now. Please wait a few minutes or check your inbox before trying again.',
    };
  }
  if (
    lower.includes('invalid email') ||
    (lower.includes('email') && lower.includes('is invalid')) ||
    lower.includes('unable to validate email address')
  ) {
    return {
      code: 'AUTH_ERROR',
      message:
        'Please enter a valid email address (reserved domains like @example.com cannot be used).',
    };
  }
  if (
    lower.includes('password') &&
    (lower.includes('least') ||
      lower.includes('weak') ||
      lower.includes('short'))
  ) {
    return {
      code: 'AUTH_ERROR',
      message:
        'Please use a stronger password (at least 8 characters with letters and numbers).',
    };
  }
  if (
    lower.includes('expired') ||
    lower.includes('otp') ||
    lower.includes('token') ||
    lower.includes('recovery')
  ) {
    return {
      code: 'INVALID_RECOVERY_LINK',
      message:
        'This recovery link is invalid or has expired. Please request a new password reset email.',
    };
  }
  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('fetch')
  ) {
    return {
      code: 'NETWORK_ERROR',
      message:
        'Network connection issue while contacting QuickBite. Please check your internet and try again.',
    };
  }

  return {
    code: 'AUTH_ERROR',
    message: rawMessage || fallbackMessage,
  };
}

async function fetchOrCreateProfileForUser(
  authUser: User
): Promise<AuthServiceResult<StudentSessionProfile>> {
  if (!supabase) {
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message: 'Supabase client is not configured.',
    };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        message: error.message || 'Unable to load your student profile.',
      };
    }

    if (profile) {
      if (profile.is_deleted) {
        await supabase.auth.signOut().catch(() => undefined);
        return {
          ok: false,
          code: 'ACCOUNT_DELETED',
          message: 'This account has been deactivated.',
        };
      }
      return {
        ok: true,
        data: mapProfileRowToSession(profile, authUser),
      };
    }

    if (attempt < 2) {
      await delay(200);
    }
  }

  // Fallback: insert own student profile if trigger hasn't populated it yet
  const meta = authUser.user_metadata ?? {};
  const fallbackName =
    typeof meta.full_name === 'string' && meta.full_name.trim().length >= 2
      ? meta.full_name.trim().slice(0, 100)
      : typeof meta.display_name === 'string' &&
          meta.display_name.trim().length >= 2
        ? meta.display_name.trim().slice(0, 100)
        : (authUser.email?.split('@')[0] || 'Campus Student').slice(0, 100);
  const rawCollegeId =
    typeof meta.selected_college_id === 'string' &&
    meta.selected_college_id.trim().length > 0
      ? meta.selected_college_id.trim()
      : null;

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: authUser.id,
      display_name: fallbackName,
      email: authUser.email ?? null,
      selected_college_id: rawCollegeId,
    })
    .select('*')
    .single();

  if (insertError || !inserted) {
    return {
      ok: false,
      code: 'AUTH_ERROR',
      message:
        insertError?.message || 'Unable to initialize your student profile.',
    };
  }

  return {
    ok: true,
    data: mapProfileRowToSession(inserted, authUser),
  };
}

export const supabaseAuthService: StudentAuthService = {
  async getSession() {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: true, data: null };
    }

    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        message: error.message || 'Could not restore authentication session.',
      };
    }

    if (!data.session?.user) {
      return { ok: true, data: null };
    }

    return fetchOrCreateProfileForUser(data.session.user);
  },

  async getProfileForUser(authUser: User) {
    return fetchOrCreateProfileForUser(authUser);
  },

  async signIn(payload) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message:
          'Supabase client is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: payload.email.trim(),
      password: payload.password,
    });

    if (error) {
      const mapped = mapAuthErrorMessage(error, 'Unable to sign in.');
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    if (!data.user || !data.session) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Sign-in did not return an active session.',
      };
    }

    return fetchOrCreateProfileForUser(data.user);
  },

  async register(payload) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message:
          'Supabase client is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      };
    }

    const trimmedName = payload.fullName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        emailRedirectTo: 'quickbite://login',
        data: {
          full_name: trimmedName,
          display_name: trimmedName,
          selected_college_id: payload.collegeId,
        },
      },
    });

    if (error) {
      const mapped = mapAuthErrorMessage(
        error,
        'Unable to create your account.'
      );
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    // Supabase returns empty identities when email already exists and confirmation is enabled
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        ok: false,
        code: 'EMAIL_EXISTS',
        message:
          'An account with this email already exists. Please sign in or reset your password.',
      };
    }

    if (!data.session || !data.user) {
      return {
        ok: false,
        code: 'EMAIL_CONFIRMATION_REQUIRED',
        message:
          'Account created! Please check your email and tap the verification link before signing in.',
      };
    }

    const profileRes = await fetchOrCreateProfileForUser(data.user);
    if (!profileRes.ok) {
      return profileRes;
    }

    // Ensure selected_college_id is persisted if trigger omitted it
    if (
      payload.collegeId &&
      profileRes.data.selectedCollegeId !== payload.collegeId
    ) {
      const updated = await this.updateProfile({
        displayName: trimmedName,
        collegeId: payload.collegeId,
      });
      if (updated.ok) {
        return updated;
      }
    }

    return profileRes;
  },

  async resendConfirmationEmail(email: string) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message: 'Supabase client is not configured.',
      };
    }

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: 'quickbite://login',
      },
    });

    if (error) {
      const mapped = mapAuthErrorMessage(
        error,
        'Could not resend verification email.'
      );
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    return { ok: true, data: undefined };
  },

  async requestPasswordRecovery(email: string) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message: 'Supabase client is not configured.',
      };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: 'quickbite://reset-password',
    });

    if (error) {
      const mapped = mapAuthErrorMessage(
        error,
        'Could not send password recovery email.'
      );
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    return { ok: true, data: undefined };
  },

  async completePasswordReset(payload) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message: 'Supabase client is not configured.',
      };
    }

    if (payload.code) {
      const { error: codeErr } = await supabase.auth.exchangeCodeForSession(
        payload.code
      );
      if (codeErr) {
        return {
          ok: false,
          code: 'INVALID_RECOVERY_LINK',
          message:
            'Your recovery link has expired or already been used. Please request a new reset email.',
        };
      }
    } else if (payload.accessToken && payload.refreshToken) {
      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: payload.accessToken,
        refresh_token: payload.refreshToken,
      });
      if (sessionErr) {
        return {
          ok: false,
          code: 'INVALID_RECOVERY_LINK',
          message:
            'Your recovery link is invalid or expired. Please request a new reset email.',
        };
      }
    } else if (payload.recoveryToken) {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: payload.recoveryToken,
        type: 'recovery',
      });
      if (otpErr) {
        return {
          ok: false,
          code: 'INVALID_RECOVERY_LINK',
          message:
            'Your recovery token is invalid or expired. Please request a new reset email.',
        };
      }
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return {
        ok: false,
        code: 'INVALID_RECOVERY_LINK',
        message:
          'No active recovery session was found. Open the reset link from your email on this device, or request a new link.',
      };
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: payload.newPassword,
    });

    if (updateErr) {
      const mapped = mapAuthErrorMessage(
        updateErr,
        'Could not update your password.'
      );
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    await supabase.auth.signOut().catch(() => undefined);
    return { ok: true, data: undefined };
  },

  async updateProfile(payload) {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message: 'Supabase client is not configured.',
      };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const authUser = sessionData.session?.user;
    if (!authUser) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Sign in required to update your profile.',
      };
    }

    const updates: Database['public']['Tables']['profiles']['Update'] = {
      display_name: payload.displayName.trim(),
    };
    if (payload.collegeId !== undefined) {
      updates.selected_college_id = payload.collegeId;
    }
    if (payload.avatarColorId !== undefined) {
      updates.avatar_color_id = payload.avatarColorId;
    }

    const { data: updatedRow, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', authUser.id)
      .select('*')
      .single();

    if (error || !updatedRow) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        message: error?.message || 'Unable to save profile changes.',
      };
    }

    return {
      ok: true,
      data: mapProfileRowToSession(updatedRow, authUser),
    };
  },

  async signOut() {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: true, data: undefined };
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        message: error.message || 'Unable to sign out right now.',
      };
    }
    return { ok: true, data: undefined };
  },

  async requestAccountDeletion() {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        code: 'BACKEND_NOT_CONNECTED',
        message: 'Supabase client is not configured.',
      };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'You must be signed in to delete your account.',
      };
    }

    const { data, error } = await supabase.functions.invoke<{
      ok?: boolean;
      message?: string;
      error?: string;
    }>('delete-account', {
      method: 'POST',
    });

    if (error) {
      let statusCode: number | undefined;
      let serverError: string | undefined;

      const context = (error as { context?: Response }).context;
      if (context && typeof context === 'object') {
        statusCode = context.status;
        if (typeof context.json === 'function') {
          try {
            const parsed = (await context.json()) as { error?: string };
            if (typeof parsed?.error === 'string') {
              serverError = parsed.error;
            }
          } catch {
            // Ignore JSON parse error
          }
        }
      }

      if (statusCode === 409) {
        return {
          ok: false,
          code: 'ACTIVE_ORDERS_EXIST',
          message:
            serverError ??
            'Active orders must be completed or cancelled before deleting your account.',
        };
      }

      if (statusCode === 401) {
        return {
          ok: false,
          code: 'UNAUTHORIZED',
          message:
            serverError ??
            'Your session is invalid or expired. Please sign in again.',
        };
      }

      return {
        ok: false,
        code: 'AUTH_ERROR',
        message:
          serverError ||
          error.message ||
          'Account deletion failed. No account data was deleted.',
      };
    }

    if (!data?.ok) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        message:
          data?.error ||
          'Account deletion did not confirm completion. No account data was deleted.',
      };
    }

    await supabase.auth.signOut().catch(() => undefined);
    return {
      ok: true,
      data:
        data.message ||
        'Your QuickBite account and personal profile data have been permanently deleted.',
    };
  },
};
