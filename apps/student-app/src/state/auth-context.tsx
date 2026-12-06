import type { Student } from '@quickbite/shared';
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

import {
  type AuthStatus,
  type PasswordResetPayload,
  prototypeAuthService,
  type RegisterPayload,
  type SignInPayload,
  type StudentAuthService,
} from '@/services/auth-service';

export type AvatarColorId = 'mint' | 'ivory' | 'teal' | 'coral';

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
    label: 'Fresh Mint',
    backgroundColor: '#B9F5D0',
    textColor: '#073B3A',
    ringColor: '#DDF7E7',
  },
  {
    id: 'ivory',
    label: 'Soft Ivory',
    backgroundColor: '#FAF9F4',
    textColor: '#073B3A',
    ringColor: '#B9F5D0',
  },
  {
    id: 'teal',
    label: 'Teal Ring',
    backgroundColor: '#0D5250',
    textColor: '#B9F5D0',
    ringColor: '#B9F5D0',
  },
  {
    id: 'coral',
    label: 'Coral Tint',
    backgroundColor: '#FFE4DF',
    textColor: '#C92A2A',
    ringColor: '#FF735C',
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
  isLoading: boolean;
  authError: string | null;
  authNotice: string | null;
  isAuthenticated: boolean;
  setSelectedCollegeId: (collegeId: string | null) => void;
  updatePrototypeProfile: (input: UpdatePrototypeProfileInput) => void;
  resetPrototypeProfile: () => void;
  clearFeedback: () => void;
  signIn: (payload: SignInPayload) => Promise<boolean>;
  register: (payload: RegisterPayload) => Promise<boolean>;
  requestPasswordRecovery: (email: string) => Promise<boolean>;
  completePasswordReset: (payload: PasswordResetPayload) => Promise<boolean>;
  signOut: () => Promise<AuthActionResult>;
  requestAccountDeletion: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({
  children,
  service = prototypeAuthService,
}: {
  children: React.ReactNode;
  service?: StudentAuthService;
}) {
  const [status, setStatus] = useState<AuthStatus>('unauthenticated');
  const [user, setUser] = useState<Student | null>(null);
  const [selectedCollegeId, setSelectedCollegeIdState] = useState<string | null>(
    null
  );
  const [prototypeProfile, setPrototypeProfile] =
    useState<PrototypeProfileDraft>(DEFAULT_PROTOTYPE_PROFILE);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const setSelectedCollegeId = useCallback((collegeId: string | null) => {
    setSelectedCollegeIdState(collegeId);
  }, []);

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

      if (input.collegeId !== undefined) {
        setSelectedCollegeIdState(input.collegeId);
      }
    },
    []
  );

  const resetPrototypeProfile = useCallback(() => {
    setPrototypeProfile(DEFAULT_PROTOTYPE_PROFILE);
  }, []);

  const clearFeedback = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const signIn = useCallback(
    async (payload: SignInPayload) => {
      setIsLoading(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const result = await service.signIn(payload);
        if (result.ok) {
          setUser(result.data);
          setStatus('authenticated');
          return true;
        }
        setAuthError(result.message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [service]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      setIsLoading(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const result = await service.register(payload);
        if (result.ok) {
          setUser(result.data);
          setStatus('authenticated');
          return true;
        }
        setAuthError(result.message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [service]
  );

  const requestPasswordRecovery = useCallback(
    async (email: string) => {
      setIsLoading(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const result = await service.requestPasswordRecovery(email);
        if (result.ok) {
          setAuthNotice('Password recovery instructions sent.');
          return true;
        }
        setAuthError(result.message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [service]
  );

  const completePasswordReset = useCallback(
    async (payload: PasswordResetPayload) => {
      setIsLoading(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const result = await service.completePasswordReset(payload);
        if (result.ok) {
          setAuthNotice('Password updated. Please sign in.');
          return true;
        }
        setAuthError(result.message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [service]
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    setIsLoading(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const result = await service.signOut();
      if (result.ok) {
        setUser(null);
        setStatus('unauthenticated');
        const message = 'Signed out.';
        setAuthNotice(message);
        return { ok: true, message };
      }
      setAuthNotice(result.message);
      return { ok: false, message: result.message };
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  const requestAccountDeletion =
    useCallback(async (): Promise<AuthActionResult> => {
      setIsLoading(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const result = await service.requestAccountDeletion();
        if (result.ok) {
          setUser(null);
          setStatus('unauthenticated');
          const message = 'Account deleted.';
          setAuthNotice(message);
          return { ok: true, message };
        }
        setAuthNotice(result.message);
        return { ok: false, message: result.message };
      } finally {
        setIsLoading(false);
      }
    }, [service]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      selectedCollegeId,
      prototypeProfile,
      isLoading,
      authError,
      authNotice,
      isAuthenticated: status === 'authenticated' && user !== null,
      setSelectedCollegeId,
      updatePrototypeProfile,
      resetPrototypeProfile,
      clearFeedback,
      signIn,
      register,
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
      isLoading,
      authError,
      authNotice,
      setSelectedCollegeId,
      updatePrototypeProfile,
      resetPrototypeProfile,
      clearFeedback,
      signIn,
      register,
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
 * Route guard preparation hook for S5 Supabase Auth integration.
 * Returns whether protected student routes require sign-in once backend auth is enabled.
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
