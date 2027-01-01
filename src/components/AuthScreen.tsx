import { useState } from 'react';
import {
  ArrowLeft,
  Clapperboard,
  Fingerprint,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { AuthStatus, AuthUser } from '../types';
import {
  completeInitialSetup,
  isWebAuthnSupported,
  loginWithPasskey,
  loginWithPassword,
  registerAccount,
  verifyLoginTotp,
  verifyLoginWithSecurityKey,
} from '../services/authService';

interface AuthScreenProps {
  authStatus: AuthStatus;
  appAuthRequestId: string | null;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({
  authStatus,
  appAuthRequestId,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 2FA verification state
  const [pending2fa, setPending2fa] = useState<{
    challengeId: string;
    methods: { totp: boolean; webauthn: boolean };
    displayName: string;
    username: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  const webAuthnAvailable = isWebAuthnSupported();

  async function handleInitialSetup(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await completeInitialSetup({
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not complete setup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await registerAccount({
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await loginWithPassword(username.trim(), password);
      if (res.requires2fa && res.challengeId && res.methods) {
        setPending2fa({
          challengeId: res.challengeId,
          methods: res.methods,
          displayName: res.user?.displayName || username.trim(),
          username: res.user?.username || username.trim(),
        });
        setTotpCode('');
      } else if (res.user && 'id' in res.user) {
        onAuthenticated(res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pending2fa) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await verifyLoginTotp(pending2fa.challengeId, totpCode.trim());
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSecurityKey2fa() {
    if (!pending2fa) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await verifyLoginWithSecurityKey(pending2fa.challengeId);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Security key verification cancelled or failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePasskeyLogin() {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await loginWithPasskey(username.trim() || undefined);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Passkey / FIDO2 sign-in cancelled or failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-stage">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            <Clapperboard size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h1 className="brand-name" style={{ fontSize: 30 }}>
              Celluloid
            </h1>
            <p className="auth-subtitle">Personal Film Archive</p>
          </div>
        </div>

        {appAuthRequestId && (
          <div className="auth-info-banner">
            <ShieldCheck size={15} />
            <span>
              Sign in with your Passkey, FIDO2 key, or password below to authorize your Celluloid Android app.
            </span>
          </div>
        )}

        {authStatus.needsSetup ? (
          <form className="auth-form" onSubmit={handleInitialSetup}>
            <div className="auth-heading-block">
              <h2 className="auth-title">Create Owner Account</h2>
              <p className="field-help" style={{ margin: 0 }}>
                Set up the administrator profile for this Celluloid server. You can enable TOTP 2FA, Passkeys, FIDO2 hardware keys, and invite additional users right after signing in.
              </p>
            </div>

            {authStatus.orphanLogCount > 0 && (
              <div className="auth-info-banner">
                <ShieldCheck size={15} />
                <span>
                  {authStatus.orphanLogCount} existing logged{' '}
                  {authStatus.orphanLogCount === 1 ? 'film' : 'films'} will automatically transfer to this owner profile.
                </span>
              </div>
            )}

            <div className="field">
              <label htmlFor="setup-username" className="field-label">
                Username
              </label>
              <input
                id="setup-username"
                className="input mono"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. bryan"
              />
            </div>

            <div className="field">
              <label htmlFor="setup-display" className="field-label">
                Display Name
              </label>
              <input
                id="setup-display"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Bryan"
              />
            </div>

            <div className="field">
              <label htmlFor="setup-password" className="field-label">
                Password (min 8 characters)
              </label>
              <input
                id="setup-password"
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="setup-confirm" className="field-label">
                Confirm Password
              </label>
              <input
                id="setup-confirm"
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {errorMsg && (
              <div className="error-note" role="alert">
                {errorMsg}
              </div>
            )}

            <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
              {busy ? <Loader2 size={15} /> : <ShieldCheck size={15} />}
              {busy ? 'Creating Owner Account...' : 'Create Owner Account'}
            </button>
          </form>
        ) : pending2fa ? (
          <div className="auth-form">
            <div className="auth-heading-block">
              <h2 className="auth-title">Two-Factor Verification</h2>
              <p className="field-help" style={{ margin: 0 }}>
                Signing in as <strong style={{ color: 'var(--text)' }}>{pending2fa.displayName}</strong>{' '}
                (<span className="mono">@{pending2fa.username}</span>)
              </p>
            </div>

            {pending2fa.methods.totp && (
              <form className="auth-form" onSubmit={handleTotpSubmit}>
                <div className="field">
                  <label htmlFor="totp-code" className="field-label">
                    Authenticator Code (6 digits) or Recovery Code
                  </label>
                  <input
                    id="totp-code"
                    className="input mono"
                    autoFocus
                    autoComplete="one-time-code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456 or XXXX-XXXX"
                  />
                </div>
                <button type="submit" className="btn btn-primary auth-submit" disabled={busy || !totpCode.trim()}>
                  {busy ? <Loader2 size={15} /> : <ShieldCheck size={15} />}
                  {busy ? 'Verifying...' : 'Verify Code'}
                </button>
              </form>
            )}

            {pending2fa.methods.totp && pending2fa.methods.webauthn && (
              <div className="auth-divider">
                <span>or</span>
              </div>
            )}

            {pending2fa.methods.webauthn && (
              <button
                type="button"
                className={`btn auth-submit ${pending2fa.methods.totp ? '' : 'btn-primary'}`}
                disabled={busy || !webAuthnAvailable}
                onClick={handleSecurityKey2fa}
              >
                <KeyRound size={15} />
                Verify with Passkey or FIDO2 Key
              </button>
            )}

            {errorMsg && (
              <div className="error-note" role="alert">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setPending2fa(null);
                setErrorMsg('');
                setTotpCode('');
              }}
            >
              <ArrowLeft size={14} />
              Back to Sign In
            </button>
          </div>
        ) : mode === 'register' && authStatus.allowSelfRegistration ? (
          <form className="auth-form" onSubmit={handleRegister}>
            <div className="auth-heading-block">
              <h2 className="auth-title">Create Profile</h2>
              <p className="field-help" style={{ margin: 0 }}>
                Start your own private film archive on this Celluloid server.
              </p>
            </div>

            <div className="field">
              <label htmlFor="reg-username" className="field-label">
                Username
              </label>
              <input
                id="reg-username"
                className="input mono"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="letters, numbers, . _ -"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-display" className="field-label">
                Display Name
              </label>
              <input
                id="reg-display"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How your name appears"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-password" className="field-label">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="reg-confirm" className="field-label">
                Confirm Password
              </label>
              <input
                id="reg-confirm"
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {errorMsg && (
              <div className="error-note" role="alert">
                {errorMsg}
              </div>
            )}

            <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
              {busy ? <Loader2 size={15} /> : <UserPlus size={15} />}
              {busy ? 'Creating Account...' : 'Create Account'}
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
            >
              Already have an account? Sign In
            </button>
          </form>
        ) : (
          <div className="auth-form">
            <form className="auth-form" onSubmit={handlePasswordLogin}>
              <div className="field">
                <label htmlFor="login-username" className="field-label">
                  Username
                </label>
                <input
                  id="login-username"
                  className="input mono"
                  required
                  autoFocus
                  autoComplete="username webauthn"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                />
              </div>

              <div className="field">
                <label htmlFor="login-password" className="field-label">
                  Password
                </label>
                <input
                  id="login-password"
                  className="input"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>

              <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
                {busy ? <Loader2 size={15} /> : null}
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="auth-divider">
              <span>or passwordless</span>
            </div>

            <button
              type="button"
              className="btn auth-submit"
              disabled={busy || !webAuthnAvailable}
              onClick={handlePasskeyLogin}
            >
              <Fingerprint size={15} />
              Sign in with Passkey or FIDO2 Key
            </button>

            <p className="field-help" style={{ margin: 0, textAlign: 'center' }}>
              Leave username blank for discoverable Passkeys, or enter your username for non-resident USB/NFC FIDO2 security keys.
            </p>

            {errorMsg && (
              <div className="error-note" role="alert">
                {errorMsg}
              </div>
            )}

            {authStatus.allowSelfRegistration && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
              >
                <UserPlus size={14} />
                Create a New Profile
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
