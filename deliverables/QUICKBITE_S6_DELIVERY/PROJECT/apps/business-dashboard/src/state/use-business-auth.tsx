import type { Database, UserRole } from '@quickbite/shared';
import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type CanteenRow = Database['public']['Tables']['canteens']['Row'];
export type CanteenStaffRow = Database['public']['Tables']['canteen_staff']['Row'];
export type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export interface CollegeSummary {
  name: string;
  short_label: string;
}

export interface AssignedCanteen extends CanteenRow {
  college: CollegeSummary | null;
}

export interface StaffAssignment {
  id: string;
  canteenId: string;
  staffRole: 'canteen_owner' | 'canteen_staff';
  canteen: AssignedCanteen;
}

export interface StaffProfile {
  id: string;
  role: UserRole;
  displayName: string;
  email: string | null;
}

export type BusinessAuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unauthorized'
  | 'authenticated';

interface BusinessAuthContextValue {
  status: BusinessAuthStatus;
  isConfigured: boolean;
  isSigningIn: boolean;
  user: User | null;
  profile: StaffProfile | null;
  assignments: StaffAssignment[];
  activeAssignment: StaffAssignment | null;
  activeCanteen: AssignedCanteen | null;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  selectCanteen: (canteenId: string) => void;
  updateActiveCanteenLocal: (updated: CanteenRow) => void;
  clearAuthError: () => void;
}

const ALLOWED_STAFF_ROLES: ReadonlySet<string> = new Set([
  'canteen_owner',
  'canteen_staff',
  'platform_admin',
]);

const UNAUTHORIZED_MESSAGE =
  'Unauthorized Access: Only authorized canteen staff assigned to an outlet may access the QuickBite Business Portal.';

const STORAGE_PREFIX = 'quickbite:business:selected_canteen:';

const BusinessAuthContext = createContext<BusinessAuthContextValue | null>(null);

interface RawJoinedCanteen extends CanteenRow {
  colleges?: CollegeSummary | CollegeSummary[] | null;
}

interface RawStaffAssignmentRow {
  id: string;
  canteen_id: string;
  staff_role: string;
  is_active: boolean;
  canteens: RawJoinedCanteen | RawJoinedCanteen[] | null;
}

function normalizeAssignedCanteen(raw: RawJoinedCanteen): AssignedCanteen {
  const rawCollege = Array.isArray(raw.colleges)
    ? (raw.colleges[0] ?? null)
    : (raw.colleges ?? null);

  const { colleges: _ignored, ...canteenFields } = raw;
  return {
    ...canteenFields,
    college: rawCollege
      ? {
          name: rawCollege.name,
          short_label: rawCollege.short_label,
        }
      : null,
  };
}

function readStoredCanteenId(userId: string): string | null {
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function writeStoredCanteenId(userId: string, canteenId: string): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, canteenId);
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function BusinessAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<BusinessAuthStatus>(
    isSupabaseConfigured ? 'loading' : 'unauthenticated'
  );
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [assignments, setAssignments] = useState<StaffAssignment[]>([]);
  const [selectedCanteenId, setSelectedCanteenId] = useState<string | null>(
    null
  );
  const [authError, setAuthError] = useState<string | null>(
    isSupabaseConfigured
      ? null
      : 'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.'
  );

  // Prevents a programmatic signOut() after an unauthorized check from wiping authError.
  const suppressNextSignedOutClearRef = useRef(false);
  const signingInRef = useRef(false);
  const resolutionSeqRef = useRef(0);

  const rejectUnauthorizedSession = useCallback(
    async (message: string, seq: number) => {
      if (seq !== resolutionSeqRef.current) return;
      suppressNextSignedOutClearRef.current = true;
      setUser(null);
      setProfile(null);
      setAssignments([]);
      setSelectedCanteenId(null);
      setAuthError(message);
      setStatus('unauthorized');

      if (supabase) {
        await supabase.auth.signOut().catch(() => undefined);
      }
    },
    []
  );

  const resolveStaffSession = useCallback(
    async (session: Session | null) => {
      const seq = ++resolutionSeqRef.current;

      if (!supabase) {
        setStatus('unauthenticated');
        return;
      }

      if (!session?.user) {
        setUser(null);
        setProfile(null);
        setAssignments([]);
        setSelectedCanteenId(null);
        setStatus((prev) =>
          suppressNextSignedOutClearRef.current && prev === 'unauthorized'
            ? 'unauthorized'
            : 'unauthenticated'
        );
        if (suppressNextSignedOutClearRef.current) {
          suppressNextSignedOutClearRef.current = false;
        }
        return;
      }

      const authUser = session.user;

      const [profileRes, staffRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, role, display_name, email, is_deleted')
          .eq('id', authUser.id)
          .maybeSingle(),
        supabase
          .from('canteen_staff')
          .select(
            'id, canteen_id, staff_role, is_active, canteens(*, colleges(name, short_label))'
          )
          .eq('user_id', authUser.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true }),
      ]);

      if (seq !== resolutionSeqRef.current) return;

      if (profileRes.error) {
        await rejectUnauthorizedSession(
          `Unable to verify staff profile: ${profileRes.error.message}`,
          seq
        );
        return;
      }

      const profileRow = profileRes.data;
      if (
        !profileRow ||
        profileRow.is_deleted ||
        !ALLOWED_STAFF_ROLES.has(profileRow.role)
      ) {
        await rejectUnauthorizedSession(UNAUTHORIZED_MESSAGE, seq);
        return;
      }

      if (staffRes.error) {
        await rejectUnauthorizedSession(
          `Unable to verify canteen staff assignment: ${staffRes.error.message}`,
          seq
        );
        return;
      }

      const rawRows = (staffRes.data ?? []) as unknown as RawStaffAssignmentRow[];
      const validAssignments: StaffAssignment[] = [];

      for (const row of rawRows) {
        const joinedCanteen = Array.isArray(row.canteens)
          ? (row.canteens[0] ?? null)
          : (row.canteens ?? null);
        if (!joinedCanteen) continue;

        validAssignments.push({
          id: row.id,
          canteenId: row.canteen_id,
          staffRole:
            row.staff_role === 'canteen_owner'
              ? 'canteen_owner'
              : 'canteen_staff',
          canteen: normalizeAssignedCanteen(joinedCanteen),
        });
      }

      if (validAssignments.length === 0) {
        await rejectUnauthorizedSession(UNAUTHORIZED_MESSAGE, seq);
        return;
      }

      const storedId = readStoredCanteenId(authUser.id);
      const initialCanteenId =
        validAssignments.find((a) => a.canteenId === storedId)?.canteenId ??
        validAssignments[0].canteenId;

      setUser(authUser);
      setProfile({
        id: profileRow.id,
        role: profileRow.role as UserRole,
        displayName: profileRow.display_name,
        email: profileRow.email ?? authUser.email ?? null,
      });
      setAssignments(validAssignments);
      setSelectedCanteenId(initialCanteenId);
      setAuthError(null);
      setStatus('authenticated');
    },
    [rejectUnauthorizedSession]
  );

  useEffect(() => {
    if (!supabase) return;

    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(error.message);
          setStatus('unauthenticated');
          return;
        }
        return resolveStaffSession(data.session);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAuthError(
          err instanceof Error ? err.message : 'Failed to restore session.'
        );
        setStatus('unauthenticated');
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        void resolveStaffSession(null);
        return;
      }
      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        if (signingInRef.current && event === 'SIGNED_IN') {
          return;
        }
        void resolveStaffSession(session);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [resolveStaffSession]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      if (!supabase) {
        setAuthError('Business Portal Supabase client is not configured.');
        return false;
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        setAuthError('Please enter both your staff email and password.');
        return false;
      }

      signingInRef.current = true;
      setIsSigningIn(true);
      setAuthError(null);
      suppressNextSignedOutClearRef.current = false;

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setAuthError(error.message);
          setStatus('unauthenticated');
          return false;
        }

        if (!data.session) {
          setAuthError('Sign-in did not return an active session.');
          setStatus('unauthenticated');
          return false;
        }

        await resolveStaffSession(data.session);
        return true;
      } catch (err: unknown) {
        setAuthError(
          err instanceof Error ? err.message : 'Unexpected sign-in error.'
        );
        return false;
      } finally {
        signingInRef.current = false;
        setIsSigningIn(false);
      }
    },
    [resolveStaffSession]
  );

  const signOut = useCallback(async () => {
    suppressNextSignedOutClearRef.current = false;
    setAuthError(null);
    setUser(null);
    setProfile(null);
    setAssignments([]);
    setSelectedCanteenId(null);
    setStatus('unauthenticated');

    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
  }, []);

  const selectCanteen = useCallback(
    (canteenId: string) => {
      const match = assignments.find((a) => a.canteenId === canteenId);
      if (!match) return;
      setSelectedCanteenId(match.canteenId);
      if (user) {
        writeStoredCanteenId(user.id, match.canteenId);
      }
    },
    [assignments, user]
  );

  const updateActiveCanteenLocal = useCallback((updated: CanteenRow) => {
    setAssignments((prev) =>
      prev.map((assignment) =>
        assignment.canteenId === updated.id
          ? {
              ...assignment,
              canteen: {
                ...updated,
                college: assignment.canteen.college,
              },
            }
          : assignment
      )
    );
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const activeAssignment = useMemo(() => {
    if (assignments.length === 0) return null;
    return (
      assignments.find((a) => a.canteenId === selectedCanteenId) ??
      assignments[0]
    );
  }, [assignments, selectedCanteenId]);

  const activeCanteen = activeAssignment?.canteen ?? null;

  const value = useMemo<BusinessAuthContextValue>(
    () => ({
      status,
      isConfigured: isSupabaseConfigured,
      isSigningIn,
      user,
      profile,
      assignments,
      activeAssignment,
      activeCanteen,
      authError,
      signIn,
      signOut,
      selectCanteen,
      updateActiveCanteenLocal,
      clearAuthError,
    }),
    [
      status,
      isSigningIn,
      user,
      profile,
      assignments,
      activeAssignment,
      activeCanteen,
      authError,
      signIn,
      signOut,
      selectCanteen,
      updateActiveCanteenLocal,
      clearAuthError,
    ]
  );

  return (
    <BusinessAuthContext.Provider value={value}>
      {children}
    </BusinessAuthContext.Provider>
  );
}

export function useBusinessAuth(): BusinessAuthContextValue {
  const ctx = useContext(BusinessAuthContext);
  if (!ctx) {
    throw new Error(
      'useBusinessAuth must be used inside <BusinessAuthProvider>.'
    );
  }
  return ctx;
}
