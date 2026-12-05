import type { Student } from '@quickbite/shared';

export type AuthStatus =
  | 'unauthenticated'
  | 'restoring'
  | 'authenticated';

export interface AuthServiceFailure {
  readonly ok: false;
  readonly code:
    | 'BACKEND_NOT_CONNECTED'
    | 'INVALID_CREDENTIALS'
    | 'EMAIL_EXISTS'
    | 'INVALID_RECOVERY_LINK';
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
}

/**
 * Contract for student authentication.
 * Replace prototypeAuthService with SupabaseAuthService during S5 without modifying UI screens.
 */
export interface StudentAuthService {
  getSession(): Promise<AuthServiceResult<Student | null>>;
  signIn(payload: SignInPayload): Promise<AuthServiceResult<Student>>;
  register(payload: RegisterPayload): Promise<AuthServiceResult<Student>>;
  requestPasswordRecovery(email: string): Promise<AuthServiceResult<void>>;
  completePasswordReset(payload: PasswordResetPayload): Promise<AuthServiceResult<void>>;
  signOut(): Promise<AuthServiceResult<void>>;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const prototypeAuthService: StudentAuthService = {
  async getSession() {
    return { ok: true, data: null };
  },

  async signIn() {
    await delay(280);
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message:
        'Authentication prototype: Supabase Auth is not connected yet (scheduled for S5). No session or token was created.',
    };
  },

  async register() {
    await delay(300);
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message:
        'Registration prototype: Supabase backend is not connected yet (scheduled for S5). Account was not created.',
    };
  },

  async requestPasswordRecovery() {
    await delay(260);
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message:
        'Password recovery prototype: Email delivery requires Supabase Auth (scheduled for S5). No recovery email was sent.',
    };
  },

  async completePasswordReset(payload) {
    await delay(260);
    if (!payload.recoveryToken) {
      return {
        ok: false,
        code: 'INVALID_RECOVERY_LINK',
        message:
          'No active recovery token. Password reset requires a valid Supabase recovery deep link (quickbite://reset-password).',
      };
    }
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message:
        'Password reset prototype: Updating credentials requires Supabase Auth (scheduled for S5).',
    };
  },

  async signOut() {
    return { ok: true, data: undefined };
  },
};
