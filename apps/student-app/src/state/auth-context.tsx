import type { Student } from '@quickbite/shared';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { registerSupabaseAuthAutoRefresh, supabase } from '@/lib/supabase';
import {
  type AuthFailureCode,
  type AuthStatus,
  type AvatarColorId,
  type PasswordResetPayload,
  type RegisterPayload,
  type SignInPayload,
  type StudentAuthService,
  type StudentSessionProfile,
  supabaseAuthService,
} from '@/services/auth-service';

export type { AvatarColorId };

export interface AvatarAccentPreset {
  readonly id: AvatarColorId;
  readonly label: string;
  readonly backgroundColor: string;
  readonly textColor: string;
  readonly ringColor: string;
}

export const AVATAR_ACCENT_PRESETS: readonly AvatarAccentPreset[] = [
  {
    id: 'mint',
    label: 'Flame Red',
    backgroundColor: '#D92B24',
    textColor: '#FAF9F4',
    ringColor: '#FFE8E6',
  },
  {
    id: 'ivory',
    label: 'Warm Ivory',
    backgroundColor: '#FAF9F4',
    textColor: '#D92B24',
    ringColor: '#FFC7C2',
  },
  {
    id: 'teal',
    label: 'Charcoal Flame',
    backgroundColor: '#1E1B1A',
    textColor: '#FF5A4E',
    ringColor: '#FFE8E6',
  },
  {
    id: 'coral',
    label: 'Soft Blush',
    backgroundColor: '#FFE8E6',
    textColor: '#A61E1E',
    ringColor: '#FF5A4E',
  },
];

export function getAvatarAccentPreset(id: AvatarColorId): AvatarAccentPreset {
  return (
    AVATAR_ACCENT_PRESETS.find((preset) => preset.id === id) ??
    AVATAR_ACCENT_PRESETS[0]
  );
}

/**
 * Derives 2-letter initials from a student display name, ignoring parenthetical
 * sample annotations such as "(Sample)".
 */
export function getStudentInitials(displayName: string): string {
  const cleaned = displayName.replace(/\([^)]*\)/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    const word = words[0];
    return word.slice(0, 2).toUpperCase();
  }
  return 'QB';
}

export interface PrototypeProfileDraft {
  readonly displayName: string;
  readonly email: string;
  readonly avatarColorId: AvatarColorId;
  readonly updatedAtLabel?: string;
  readonly isSamplePreview: true;
}

export interface UpdatePrototypeProfileInput {
  displayName: string;
  collegeId?: string | null;
  avatarColorId?: AvatarColorId;
}

export interface AuthActionResult {
  readonly ok: boolean;
  readonly message: string;
}

const DEFAULT_PROTOTYPE_PROFILE: PrototypeProfileDraft = {
  displayName: 'Aarav Sharma (Sample)',
  email: 'sample.student@campus.edu',
  avatarColorId: 'mint',
  isSamplePreview: true,
};

interface AuthContextValue {
  status: AuthStatus;
  user: Student | null;
  selectedCollegeId: string | null;
  prototypeProfile: PrototypeProfileDraft;
  avatarColorId: AvatarColorId;
  isLoading: boolean;
  authError: string | null;
  authErrorCode: AuthFailureCode | null;
  authNotice: string | null;
  isAuthenticated: boolean;
  setSelectedCollegeId: (collegeId: string | null) => void;
  updatePrototypeProfile: (input: UpdatePrototypeProfileInput) => void;
  updateProfile: (input: UpdatePrototypeProfileInput) => Promise<AuthActionResult>;
  resetPrototypeProfile: () => void;
  clearFeedback: () => void;
  signIn: (payload: SignInPayload) => Promise<boolean>;
  register: (payload: RegisterPayload) => Promise<boolean>;
  resendConfirmationEmail: (email: string) => Promise<AuthActionResult>;
  requestPasswordRecovery: (email: string) => Promise<boolean>;
  completePasswordReset: (payload: PasswordResetPayload) => Promise<boolean>;
  signOut: () => Promise<AuthActionResult>;
  requestAccountDeletion: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({
  children,
  service = supabaseAuthService,
}: {
  children: React.ReactNode;
  service?: StudentAuthService;
}) {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<Student | null>(null);
  const [selectedCollegeId, setSelectedCollegeIdState] = useState<string | null>(
    null
  );
  const [avatarColorId, setAvatarColorId] = useState<AvatarColorId>('mint');
  const [prototypeProfile, setPrototypeProfile] =
    useState<PrototypeProfileDraft>(DEFAULT_PROTOTYPE_PROFILE);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<AuthFailureCode | null>(
    null
  );
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const authOperationInFlightRef = useRef(false);
  const userRef = useRef<Student | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const applySessionProfile = useCallback((profile: StudentSessionProfile) => {
    setUser(profile.student);
    setAvatarColorId(profile.avatarColorId);
    if (profile.selectedCollegeId) {
      setSelectedCollegeIdState(profile.selectedCollegeId);
    }
    setStatus('authenticated');
  }, []);

  const clearAuthenticatedSessionState = useCallback(() => {
    setUser(null);
    setAvatarColorId('mint');
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    registerSupabaseAuthAutoRefresh();

    let isCancelled = false;

    const restoreInitialSession = async () => {
      try {
        const res = await service.getSession();
        if (isCancelled || !isMountedRef.current) return;

        if (res.ok && res.data) {
          applySessionProfile(res.data);
        } else {
          clearAuthenticatedSessionState();
          if (!res.ok) {
            setAuthError(res.message);
            setAuthErrorCode(res.code);
          }
        }
      } catch {
        if (!isCancelled && isMountedRef.current) {
          clearAuthenticatedSessionState();
        }
      }
    };

    void restoreInitialSession();

    const authSubscription = supabase?.auth.onAuthStateChange(
      async (event, session) => {
        if (isCancelled || !isMountedRef.current) return;

        if (event === 'SIGNED_OUT' || !session?.user) {
          if (!authOperationInFlightRef.current) {
            clearAuthenticatedSessionState();
          }
          return;
        }

        if (authOperationInFlightRef.current) {
          return;
        }

        if (
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED'
        ) {
          const profileRes = await service.getProfileForUser(session.user);
          if (isCancelled || !isMountedRef.current) return;
          if (profileRes.ok) {
            applySessionProfile(profileRes.data);
          } else {
            clearAuthenticatedSessionState();
          }
        }
      }
    );

    return () => {
      isCancelled = true;
      isMountedRef.current = false;
      authSubscription?.data.subscription.unsubscribe();
    };
  }, [applySessionProfile, clearAuthenticatedSessionState, service]);

  const setSelectedCollegeId = useCallback(
    (collegeId: string | null) => {
      setSelectedCollegeIdState(collegeId);
      const activeUser = userRef.current;
      if (activeUser && collegeId) {
        void service
          .updateProfile({
            displayName: activeUser.displayName,
            collegeId,
          })
          .then((res) => {
            if (isMountedRef.current && res.ok) {
              applySessionProfile(res.data);
            }
          })
          .catch(() => {
            // Keep optimistic local campus selection; next sync will retry.
          });
      }
    },
    [applySessionProfile, service]
  );

  const updatePrototypeProfile = useCallback(
    (input: UpdatePrototypeProfileInput) => {
      const trimmedName = input.displayName.trim();
      const updatedAtLabel = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });

      setPrototypeProfile((prev) => ({
        ...prev,
        displayName: trimmedName || prev.displayName,
        avatarColorId: input.avatarColorId ?? prev.avatarColorId,
        updatedAtLabel,
        isSamplePreview: true,
      }));

      if (input.avatarColorId) {
        setAvatarColorId(input.avatarColorId);
      }

      if (input.collegeId !== undefined) {
        setSelectedCollegeIdState(input.collegeId);
      }
    },
    []
  );

  const updateProfile = useCallback(
    async (input: UpdatePrototypeProfileInput): Promise<AuthActionResult> => {
      const activeUser = userRef.current;
      if (!activeUser) {
        updatePrototypeProfile(input);
        return {
          ok: true,
          message: 'Updated in local developer preview.',
        };
      }

      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const res = await service.updateProfile({
          displayName: input.displayName,
          collegeId: input.collegeId,
          avatarColorId: input.avatarColorId,
        });
        if (!isMountedRef.current) {
          return { ok: false, message: 'Component unmounted.' };
        }
        if (res.ok) {
          applySessionProfile(res.data);
          return { ok: true, message: 'Profile saved to your account.' };
        }
        setAuthError(res.message);
        setAuthErrorCode(res.code);
        return { ok: false, message: res.message };
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [applySessionProfile, service, updatePrototypeProfile]
  );

  const resetPrototypeProfile = useCallback(() => {
    setPrototypeProfile(DEFAULT_PROTOTYPE_PROFILE);
    if (!userRef.current) {
      setAvatarColorId('mint');
    }
  }, []);

  const clearFeedback = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
  }, []);

  const signIn = useCallback(
    async (payload: SignInPayload) => {
      authOperationInFlightRef.current = true;
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.signIn(payload);
        if (!isMountedRef.current) return false;
        if (result.ok) {
          applySessionProfile(result.data);
          return true;
        }
        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return false;
      } finally {
        authOperationInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [applySessionProfile, service]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      authOperationInFlightRef.current = true;
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.register(payload);
        if (!isMountedRef.current) return false;

        if (result.ok) {
          applySessionProfile(result.data);
          return true;
        }

        if (result.code === 'EMAIL_CONFIRMATION_REQUIRED') {
          setStatus('unauthenticated');
          setAuthErrorCode(result.code);
          setAuthNotice(result.message);
          return false;
        }

        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return false;
      } finally {
        authOperationInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [applySessionProfile, service]
  );

  const resendConfirmationEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.resendConfirmationEmail(email);
        if (!isMountedRef.current) {
          return { ok: false, message: 'Component unmounted.' };
        }
        if (result.ok) {
          const message =
            'Verification email sent! Please check your inbox and spam folder.';
          setAuthNotice(message);
          return { ok: true, message };
        }
        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return { ok: false, message: result.message };
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [service]
  );

  const requestPasswordRecovery = useCallback(
    async (email: string) => {
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.requestPasswordRecovery(email);
        if (!isMountedRef.current) return false;
        if (result.ok) {
          setAuthNotice(
            'Password reset instructions sent! Check your email for the recovery link.'
          );
          return true;
        }
        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return false;
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [service]
  );

  const completePasswordReset = useCallback(
    async (payload: PasswordResetPayload) => {
      authOperationInFlightRef.current = true;
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.completePasswordReset(payload);
        if (!isMountedRef.current) return false;
        if (result.ok) {
          clearAuthenticatedSessionState();
          setAuthNotice(
            'Password updated successfully. Please sign in with your new password.'
          );
          return true;
        }
        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return false;
      } finally {
        authOperationInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [clearAuthenticatedSessionState, service]
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    authOperationInFlightRef.current = true;
    setIsLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
    try {
      const result = await service.signOut();
      if (!isMountedRef.current) {
        return { ok: false, message: 'Component unmounted.' };
      }
      if (result.ok) {
        clearAuthenticatedSessionState();
        const message = 'Signed out cleanly.';
        setAuthNotice(message);
        return { ok: true, message };
      }
      setAuthError(result.message);
      setAuthErrorCode(result.code);
      return { ok: false, message: result.message };
    } finally {
      authOperationInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [clearAuthenticatedSessionState, service]);

  const requestAccountDeletion =
    useCallback(async (): Promise<AuthActionResult> => {
      authOperationInFlightRef.current = true;
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);
      setAuthNotice(null);
      try {
        const result = await service.requestAccountDeletion();
        if (!isMountedRef.current) {
          return { ok: false, message: 'Component unmounted.' };
        }
        if (result.ok) {
          clearAuthenticatedSessionState();
          setSelectedCollegeIdState(null);
          setAuthNotice(result.data);
          return { ok: true, message: result.data };
        }
        setAuthError(result.message);
        setAuthErrorCode(result.code);
        return { ok: false, message: result.message };
      } finally {
        authOperationInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    }, [clearAuthenticatedSessionState, service]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      selectedCollegeId,
      prototypeProfile,
      avatarColorId,
      isLoading,
      authError,
      authErrorCode,
      authNotice,
      isAuthenticated: status === 'authenticated' && user !== null,
      setSelectedCollegeId,
      updatePrototypeProfile,
      updateProfile,
      resetPrototypeProfile,
      clearFeedback,
      signIn,
      register,
      resendConfirmationEmail,
      requestPasswordRecovery,
      completePasswordReset,
      signOut,
      requestAccountDeletion,
    }),
    [
      status,
      user,
      selectedCollegeId,
      prototypeProfile,
      avatarColorId,
      isLoading,
      authError,
      authErrorCode,
      authNotice,
      setSelectedCollegeId,
      updatePrototypeProfile,
      updateProfile,
      resetPrototypeProfile,
      clearFeedback,
      signIn,
      register,
      resendConfirmationEmail,
      requestPasswordRecovery,
      completePasswordReset,
      signOut,
      requestAccountDeletion,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

/**
 * Route guard helper for Supabase Auth integration.
 */
export function useProtectedRouteState() {
  const { status, isAuthenticated, selectedCollegeId } = useAuth();
  return useMemo(
    () => ({
      isRestoring: status === 'restoring',
      isAuthenticated,
      hasCompletedCollegeSelection: selectedCollegeId !== null,
    }),
    [status, isAuthenticated, selectedCollegeId]
  );
}
