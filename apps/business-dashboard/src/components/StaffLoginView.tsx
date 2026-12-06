import { type FormEvent, useState } from 'react';

import { useBusinessAuth } from '../state/use-business-auth';

export function StaffLoginView() {
  const {
    status,
    isConfigured,
    isSigningIn,
    authError,
    signIn,
    clearAuthError,
  } = useBusinessAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await signIn(email, password);
  };

  const isUnauthorized =
    status === 'unauthorized' ||
    Boolean(authError?.startsWith('Unauthorized Access'));

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-card__brand">
          <span className="login-card__wordmark">QuickBite</span>
          <span className="login-card__underline" />
          <span className="login-card__portal-tag">
            Canteen Staff &amp; Kitchen Portal
          </span>
        </div>

        <div className="login-card__intro">
          <h1>Staff Sign In</h1>
          <p>
            Sign in with your assigned canteen staff or owner credentials to
            manage live orders, counter payments, and outlet menus.
          </p>
        </div>

        {authError && (
          <div
            className={`login-alert ${
              isUnauthorized ? 'login-alert--unauthorized' : 'login-alert--error'
            }`}
            role="alert">
            <div className="login-alert__content">
              <strong>
                {isUnauthorized ? 'Unauthorized Access' : 'Sign-in Failed'}
              </strong>
              <p>{authError}</p>
            </div>
            <button
              type="button"
              className="login-alert__close"
              onClick={clearAuthError}
              aria-label="Dismiss alert">
              ×
            </button>
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="staff-email">Staff Email</label>
            <input
              id="staff-email"
              type="email"
              autoComplete="email"
              placeholder="kitchen@canteen.quickbite.in"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={!isConfigured || isSigningIn}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="staff-password">Password</label>
            <input
              id="staff-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={!isConfigured || isSigningIn}
              required
            />
          </div>

          <button
            type="submit"
            className="login-submit-btn"
            disabled={!isConfigured || isSigningIn}>
            {isSigningIn ? 'Verifying Staff Access...' : 'Sign In to Portal'}
          </button>
        </form>

        <div className="login-card__footer-note">
          <strong>Strict Outlet Access</strong>
          <span>
            Only active <code>canteen_staff</code>,{' '}
            <code>canteen_owner</code>, and <code>platform_admin</code>{' '}
            accounts assigned to a canteen can access this portal. Student
            accounts are automatically blocked.
          </span>
        </div>
      </div>
    </div>
  );
}
