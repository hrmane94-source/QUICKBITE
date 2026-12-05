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

interface AuthContextValue {
  status: AuthStatus;
  user: Student | null;
  selectedCollegeId: string | null;
  isLoading: boolean;
  authError: string | null;
  authNotice: string | null;
  isAuthenticated: boolean;
  setSelectedCollegeId: (collegeId: string | null) => void;
  clearFeedback: () => void;
  signIn: (payload: SignInPayload) => Promise<boolean>;
  register: (payload: RegisterPayload) => Promise<boolean>;
  requestPasswordRecovery: (email: string) => Promise<boolean>;
  completePasswordReset: (payload: PasswordResetPayload) => Promise<boolean>;
  signOut: () => Promise<void>;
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
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const setSelectedCollegeId = useCallback((collegeId: string | null) => {
    setSelectedCollegeIdState(collegeId);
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

  const signOut = useCallback(async () => {
    setIsLoading(true);
    try {
      await service.signOut();
      setUser(null);
      setStatus('unauthenticated');
      setAuthError(null);
      setAuthNotice(null);
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      selectedCollegeId,
      isLoading,
      authError,
      authNotice,
      isAuthenticated: status === 'authenticated' && user !== null,
      setSelectedCollegeId,
      clearFeedback,
      signIn,
      register,
      requestPasswordRecovery,
      completePasswordReset,
      signOut,
    }),
    [
      status,
      user,
      selectedCollegeId,
      isLoading,
      authError,
      authNotice,
      setSelectedCollegeId,
      clearFeedback,
      signIn,
      register,
      requestPasswordRecovery,
      completePasswordReset,
      signOut,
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
