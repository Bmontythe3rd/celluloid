import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Fingerprint,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Shield,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, PasskeyInfo, SessionInfo, TotpSetupData, UserRole } from '../types';
import {
  adminCreateUser,
  adminDeleteUser,
  adminUpdateUser,
  changePassword,
  deleteWebAuthnKey,
  disableTotp,
  enableTotp,
  enrollWebAuthnKey,
  fetchAccountDetails,
  fetchAdminUsers,
  isWebAuthnSupported,
  revokeSession,
  startTotpSetup,
  updateProfile,
} from '../services/authService';

interface AccountModalProps {
  currentUser: AuthUser;
  initialTab?: 'profile' | 'security' | 'users';
  allowSelfRegistration: boolean;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onToggleSelfRegistration: (allow: boolean) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AccountModal({
  currentUser,
  initialTab = 'profile',
  allowSelfRegistration,
  onClose,
  onUserUpdated,
  onToggleSelfRegistration,
  onLogout,
}: AccountModalProps) {
  const isAdmin = currentUser.role === 'admin';
  const [tab, setTab] = useState<'profile' | 'security' | 'users'>(
    initialTab === 'users' && !isAdmin ? 'profile' : initialTab
  );

  // Profile state
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [annualGoal, setAnnualGoal] = useState(currentUser.annualGoal);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Security state
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [totpSetup, setTotpSetup] = useState<TotpSetupData | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disableTotpPassword, setDisableTotpPassword] = useState('');
  const [disableTotpCode, setDisableTotpCode] = useState('');
  const [keyLabel, setKeyLabel] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Admin Users state
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserDisplay, setNewUserDisplay] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('member');
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Global feedback
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const webAuthnAvailable = isWebAuthnSupported();

  const loadAccount = useCallback(async () => {
    setLoadingAccount(true);
    try {
      const data = await fetchAccountDetails();
      setPasskeys(data.passkeys);
      setSessions(data.sessions);
      onUserUpdated(data.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load security details.');
    } finally {
      setLoadingAccount(false);
    }
  }, [onUserUpdated]);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const data = await fetchAdminUsers();
      setUsersList(data.users);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load users.');
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (tab === 'security') {
      loadAccount();
    } else if (tab === 'users' && isAdmin) {
      loadUsers();
    }
  }, [isAdmin, loadAccount, loadUsers, tab]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await updateProfile({ displayName, bio, annualGoal });
      onUserUpdated(res.user);
      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusMsg('Password updated. Other active sessions were signed out.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartTotp() {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const setup = await startTotpSetup();
      setTotpSetup(setup);
      setTotpVerifyCode('');
      setRecoveryCodes([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start TOTP setup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmTotp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await enableTotp(totpVerifyCode.trim());
      onUserUpdated(res.user);
      setTotpSetup(null);
      setTotpVerifyCode('');
      setRecoveryCodes(res.recoveryCodes);
      setStatusMsg('TOTP two-factor authentication is now enabled. Save your recovery codes below!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableTotp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await disableTotp({
        password: disableTotpPassword || undefined,
        code: disableTotpCode.trim() || undefined,
      });
      onUserUpdated(res.user);
      setDisableTotpPassword('');
      setDisableTotpCode('');
      setRecoveryCodes([]);
      setStatusMsg('TOTP 2FA has been disabled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not disable TOTP.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollKey(keyType: 'passkey' | 'security_key') {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await enrollWebAuthnKey(keyType, keyLabel);
      setPasskeys((prev) => [res.passkey, ...prev]);
      onUserUpdated(res.user);
      setKeyLabel('');
      setStatusMsg(
        keyType === 'security_key'
          ? `FIDO2 security key "${res.passkey.name}" registered.`
          : `Passkey "${res.passkey.name}" registered.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Key enrollment was cancelled or could not complete.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteKey(id: string) {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await deleteWebAuthnKey(id);
      setPasskeys((prev) => prev.filter((k) => k.id !== id));
      onUserUpdated(res.user);
      setStatusMsg('Key removed from your account.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove key.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeSession(id: string) {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setStatusMsg('Session signed out.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not revoke session.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await adminCreateUser({
        username: newUsername.trim(),
        displayName: newUserDisplay.trim() || newUsername.trim(),
        password: newUserPassword,
        role: newUserRole,
      });
      setUsersList((prev) => [...prev, { ...res.user, logCount: 0 }]);
      setNewUsername('');
      setNewUserDisplay('');
      setNewUserPassword('');
      setNewUserRole('member');
      setStatusMsg(`Created profile for @${res.user.username}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create user.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminToggleRole(u: AuthUser) {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const nextRole: UserRole = u.role === 'admin' ? 'member' : 'admin';
      const res = await adminUpdateUser(u.id, { role: nextRole });
      setUsersList((prev) =>
        prev.map((item) => (item.id === u.id ? { ...res.user, logCount: item.logCount } : item))
      );
      if (u.id === currentUser.id) onUserUpdated(res.user);
      setStatusMsg(`Updated @${u.username} role to ${nextRole}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update role.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminToggleDisabled(u: AuthUser) {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await adminUpdateUser(u.id, { disabled: !u.disabled });
      setUsersList((prev) =>
        prev.map((item) => (item.id === u.id ? { ...res.user, logCount: item.logCount } : item))
      );
      setStatusMsg(`@${u.username} is now ${res.user.disabled ? 'disabled' : 'active'}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update account status.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminResetPassword(userId: string) {
    if (resetPasswordVal.length < 8) {
      setErrorMsg('Reset password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await adminUpdateUser(userId, { newPassword: resetPasswordVal });
      setResetTargetId(null);
      setResetPasswordVal('');
      setStatusMsg('User password reset.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminDeleteUser(u: AuthUser) {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await adminDeleteUser(u.id);
      setUsersList((prev) => prev.filter((item) => item.id !== u.id));
      setStatusMsg(`Deleted @${u.username} and their archive.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete user.');
    } finally {
      setBusy(false);
    }
  }

  function copyText(text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1800);
    });
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <div className="modal-header">
          <div>
            <h2 id="account-modal-title" className="modal-title">
              Account &amp; Security
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {currentUser.displayName} · <span className="mono">@{currentUser.username}</span> ·{' '}
              <span className="mono">{currentUser.role.toUpperCase()}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close account modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="account-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'profile'}
            className={`account-tab ${tab === 'profile' ? 'account-tab--active' : ''}`}
            onClick={() => {
              setTab('profile');
              setStatusMsg('');
              setErrorMsg('');
            }}
          >
            <User size={14} />
            Profile
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'security'}
            className={`account-tab ${tab === 'security' ? 'account-tab--active' : ''}`}
            onClick={() => {
              setTab('security');
              setStatusMsg('');
              setErrorMsg('');
            }}
          >
            <Shield size={14} />
            2FA &amp; Passkeys
          </button>
          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'users'}
              className={`account-tab ${tab === 'users' ? 'account-tab--active' : ''}`}
              onClick={() => {
                setTab('users');
                setStatusMsg('');
                setErrorMsg('');
              }}
            >
              <Users size={14} />
              Users
            </button>
          )}
        </div>

        <div className="modal-body">
          {statusMsg && <div className="status-note">{statusMsg}</div>}
          {errorMsg && (
            <div className="error-note" role="alert">
              {errorMsg}
            </div>
          )}

          {tab === 'profile' && (
            <>
              <form className="settings-section" onSubmit={handleSaveProfile}>
                <h3 className="settings-heading">Your Profile</h3>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="prof-display" className="field-label">
                      Display Name
                    </label>
                    <input
                      id="prof-display"
                      className="input"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-goal" className="field-label">
                      Annual Movie Goal (0 to hide)
                    </label>
                    <input
                      id="prof-goal"
                      className="input mono"
                      type="number"
                      min={0}
                      max={1000}
                      value={annualGoal}
                      onChange={(e) => setAnnualGoal(Number.parseInt(e.target.value, 10) || 0)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="prof-bio" className="field-label">
                    Profile Bio / Favorite Cinema Note (optional)
                  </label>
                  <input
                    id="prof-bio"
                    className="input"
                    maxLength={300}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="e.g. 70mm fan, sci-fi & neo-noir archivist"
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    Save Profile
                  </button>
                </div>
              </form>

              <form className="settings-section" onSubmit={handleChangePassword}>
                <h3 className="settings-heading">Change Password</h3>
                <div className="field">
                  <label htmlFor="pwd-current" className="field-label">
                    Current Password
                  </label>
                  <input
                    id="pwd-current"
                    className="input"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="pwd-new" className="field-label">
                      New Password (min 8 chars)
                    </label>
                    <input
                      id="pwd-new"
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pwd-confirm" className="field-label">
                      Confirm New Password
                    </label>
                    <input
                      id="pwd-confirm"
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn" disabled={busy}>
                    Update Password
                  </button>
                </div>
              </form>

              <div className="settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 className="settings-heading">Sign Out</h3>
                    <p className="field-help" style={{ margin: '4px 0 0' }}>
                      End your current session on this browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={async () => {
                      await onLogout();
                      onClose();
                    }}
                  >
                    <LogOut size={14} />
                    Sign Out
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'security' && (
            <>
              {/* TOTP Authenticator App 2FA */}
              <div className="settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <h3 className="settings-heading">Authenticator App (TOTP 2FA)</h3>
                    <p className="field-help" style={{ margin: '3px 0 0' }}>
                      Works with Google Authenticator, 1Password, Bitwarden, Authy, or Ente Auth.
                    </p>
                  </div>
                  <span
                    className={`security-badge mono ${
                      currentUser.totpEnabled ? 'security-badge--on' : ''
                    }`}
                  >
                    {currentUser.totpEnabled ? 'ENABLED' : 'OFF'}
                  </span>
                </div>

                {!currentUser.totpEnabled && !totpSetup && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={handleStartTotp}
                    >
                      <ShieldCheck size={14} />
                      Set Up TOTP 2FA
                    </button>
                  </div>
                )}

                {totpSetup && (
                  <form className="totp-setup-card" onSubmit={handleConfirmTotp}>
                    <div className="totp-qr-row">
                      <img
                        src={totpSetup.qrDataUrl}
                        alt="Scan this QR code in your authenticator app"
                        className="totp-qr-img"
                      />
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <p className="field-help" style={{ margin: 0 }}>
                          1. Scan the QR code with your authenticator app, or copy the setup key manually:
                        </p>
                        <div className="totp-secret-box">
                          <code className="mono" style={{ wordBreak: 'break-all', fontSize: 12 }}>
                            {totpSetup.manualSecret}
                          </code>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => copyText(totpSetup.manualSecret)}
                            title="Copy secret key"
                          >
                            {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </div>
                        <div className="field">
                          <label htmlFor="totp-confirm-code" className="field-label">
                            2. Enter the 6-digit code to activate
                          </label>
                          <input
                            id="totp-confirm-code"
                            className="input mono"
                            required
                            maxLength={8}
                            value={totpVerifyCode}
                            onChange={(e) => setTotpVerifyCode(e.target.value)}
                            placeholder="123456"
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="submit" className="btn btn-primary" disabled={busy}>
                            Activate TOTP 2FA
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setTotpSetup(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}

                {recoveryCodes.length > 0 && (
                  <div className="recovery-codes-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>Save Your Single-Use Recovery Codes</strong>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => copyText(recoveryCodes.join('\n'))}
                      >
                        {copiedSecret ? <Check size={13} /> : <Copy size={13} />}
                        Copy All
                      </button>
                    </div>
                    <p className="field-help" style={{ margin: 0 }}>
                      Store these safely. Each code can be used once if you ever lose access to your authenticator app. They won’t be shown again.
                    </p>
                    <div className="recovery-codes-grid mono">
                      {recoveryCodes.map((c) => (
                        <span key={c} className="recovery-code-item">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {currentUser.totpEnabled && (
                  <form className="totp-disable-row" onSubmit={handleDisableTotp}>
                    <span className="field-help">
                      Recovery codes remaining: <strong className="mono">{currentUser.recoveryCodesRemaining}</strong>. To disable TOTP, confirm with your password or a current 6-digit code:
                    </span>
                    <div className="form-grid-2">
                      <input
                        className="input"
                        type="password"
                        placeholder="Current password"
                        value={disableTotpPassword}
                        onChange={(e) => setDisableTotpPassword(e.target.value)}
                      />
                      <input
                        className="input mono"
                        placeholder="Or 6-digit TOTP code"
                        value={disableTotpCode}
                        onChange={(e) => setDisableTotpCode(e.target.value)}
                      />
                    </div>
                    <div>
                      <button
                        type="submit"
                        className="btn btn-danger"
                        disabled={busy || (!disableTotpPassword && !disableTotpCode.trim())}
                      >
                        Disable TOTP 2FA
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Passkeys & FIDO2 Hardware Security Keys */}
              <div className="settings-section">
                <h3 className="settings-heading">Passkeys &amp; FIDO2 Hardware Security Keys</h3>
                <p className="field-help" style={{ margin: 0 }}>
                  Register biometric Passkeys (Face ID, Touch ID, Windows Hello, 1Password) or hardware FIDO2 keys (YubiKey, Google Titan) for passwordless login and hardware-backed 2FA. Requires HTTPS (e.g. Tailscale Serve) or <code>localhost</code>.
                </p>

                <div className="field">
                  <label htmlFor="webauthn-label" className="field-label">
                    Key Label (optional)
                  </label>
                  <input
                    id="webauthn-label"
                    className="input"
                    maxLength={80}
                    value={keyLabel}
                    onChange={(e) => setKeyLabel(e.target.value)}
                    placeholder="e.g. MacBook Touch ID, Pixel Passkey, YubiKey 5C NFC"
                  />
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !webAuthnAvailable}
                    onClick={() => handleEnrollKey('passkey')}
                  >
                    <Fingerprint size={14} />
                    Add Passkey
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy || !webAuthnAvailable}
                    onClick={() => handleEnrollKey('security_key')}
                  >
                    <KeyRound size={14} />
                    Add FIDO2 Security Key
                  </button>
                </div>

                {loadingAccount ? (
                  <div className="notice-copy">
                    <Loader2 size={14} />
                    <span>Loading registered keys...</span>
                  </div>
                ) : passkeys.length === 0 ? (
                  <p className="field-help" style={{ margin: 0 }}>
                    No passkeys or FIDO2 security keys registered yet.
                  </p>
                ) : (
                  <div className="security-list">
                    {passkeys.map((k) => (
                      <div key={k.id} className="security-list-row">
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                          {k.keyType === 'security_key' ? (
                            <KeyRound size={15} style={{ marginTop: 2, color: 'var(--silver)', flexShrink: 0 }} />
                          ) : (
                            <Fingerprint size={15} style={{ marginTop: 2, color: 'var(--silver)', flexShrink: 0 }} />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text)' }}>
                              {k.name}
                            </div>
                            <div className="field-help mono" style={{ fontSize: 11 }}>
                              {k.keyType === 'security_key' ? 'FIDO2 KEY' : 'PASSKEY'}
                              {k.transports.length > 0 ? ` · ${k.transports.join(', ')}` : ''}
                              {` · Added ${k.createdAt.slice(0, 10)}`}
                              {k.lastUsedAt ? ` · Used ${k.lastUsedAt.slice(0, 10)}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          disabled={busy}
                          onClick={() => handleDeleteKey(k.id)}
                          aria-label={`Remove ${k.name}`}
                          title="Remove key"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Sessions */}
              <div className="settings-section">
                <h3 className="settings-heading">Active Sessions</h3>
                <div className="security-list">
                  {sessions.map((s) => (
                    <div key={s.id} className="security-list-row">
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                        <Monitor size={15} style={{ marginTop: 2, color: 'var(--silver)', flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, color: 'var(--text)', wordBreak: 'break-word' }}>
                            {s.userAgent ? s.userAgent.slice(0, 72) : 'Client session'}
                            {s.current && (
                              <span className="security-badge security-badge--on mono" style={{ marginLeft: 8 }}>
                                CURRENT
                              </span>
                            )}
                          </div>
                          <div className="field-help mono" style={{ fontSize: 11 }}>
                            {s.ipAddress || 'Tailnet'} · Last active {s.lastSeenAt.slice(0, 16).replace('T', ' ')}
                          </div>
                        </div>
                      </div>
                      {!s.current && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() => handleRevokeSession(s.id)}
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'users' && isAdmin && (
            <>
              <div className="settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <h3 className="settings-heading">Self-Registration</h3>
                    <p className="field-help" style={{ margin: '3px 0 0' }}>
                      Allow visitors on your tailnet to create their own Celluloid profile on the login page.
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`toggle-pill ${allowSelfRegistration ? 'toggle-pill--active' : ''}`}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg('');
                      try {
                        await onToggleSelfRegistration(!allowSelfRegistration);
                        setStatusMsg(
                          !allowSelfRegistration
                            ? 'Self-registration enabled.'
                            : 'Self-registration disabled (admin invite only).'
                        );
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Could not update setting.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {allowSelfRegistration ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>

              <form className="settings-section" onSubmit={handleAdminCreateUser}>
                <h3 className="settings-heading">Add New User</h3>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="admin-new-user" className="field-label">
                      Username *
                    </label>
                    <input
                      id="admin-new-user"
                      className="input mono"
                      required
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="e.g. alex"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="admin-new-display" className="field-label">
                      Display Name
                    </label>
                    <input
                      id="admin-new-display"
                      className="input"
                      value={newUserDisplay}
                      onChange={(e) => setNewUserDisplay(e.target.value)}
                      placeholder="e.g. Alex"
                    />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="admin-new-pwd" className="field-label">
                      Initial Password (min 8 chars) *
                    </label>
                    <input
                      id="admin-new-pwd"
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="admin-new-role" className="field-label">
                      Role
                    </label>
                    <select
                      id="admin-new-role"
                      className="input"
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    >
                      <option value="member">Member (own movie archive)</option>
                      <option value="admin">Admin (manage users &amp; API keys)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <UserPlus size={14} />
                    Add User
                  </button>
                </div>
              </form>

              <div className="settings-section">
                <h3 className="settings-heading">All Users ({usersList.length})</h3>
                {loadingUsers ? (
                  <div className="notice-copy">
                    <Loader2 size={14} />
                    <span>Loading users...</span>
                  </div>
                ) : (
                  <div className="security-list">
                    {usersList.map((u) => (
                      <div key={u.id} className="admin-user-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>
                              {u.displayName}
                            </strong>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              @{u.username}
                            </span>
                            <span className={`security-badge mono ${u.role === 'admin' ? 'security-badge--on' : ''}`}>
                              {u.role.toUpperCase()}
                            </span>
                            {u.disabled && (
                              <span className="security-badge security-badge--danger mono">
                                DISABLED
                              </span>
                            )}
                          </div>
                          <div className="field-help mono" style={{ fontSize: 11, marginTop: 4 }}>
                            {u.logCount ?? 0} films · {u.totpEnabled ? 'TOTP ON' : 'No TOTP'} ·{' '}
                            {u.passkeyCount + u.securityKeyCount}{' '}
                            {u.passkeyCount + u.securityKeyCount === 1 ? 'key' : 'keys'}
                          </div>

                          {resetTargetId === u.id && (
                            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                              <input
                                className="input"
                                type="password"
                                minLength={8}
                                style={{ maxWidth: 220 }}
                                placeholder="New password (8+ chars)"
                                value={resetPasswordVal}
                                onChange={(e) => setResetPasswordVal(e.target.value)}
                              />
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busy}
                                onClick={() => handleAdminResetPassword(u.id)}
                              >
                                Save Password
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => {
                                  setResetTargetId(null);
                                  setResetPasswordVal('');
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => handleAdminToggleRole(u)}
                          >
                            {u.role === 'admin' ? 'Make Member' : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => {
                              setResetTargetId(resetTargetId === u.id ? null : u.id);
                              setResetPasswordVal('');
                            }}
                          >
                            Reset Password
                          </button>
                          {u.id !== currentUser.id && (
                            <>
                              <button
                                type="button"
                                className="btn"
                                disabled={busy}
                                onClick={() => handleAdminToggleDisabled(u)}
                              >
                                {u.disabled ? 'Enable' : 'Disable'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-icon"
                                disabled={busy}
                                onClick={() => handleAdminDeleteUser(u)}
                                title={`Delete @${u.username}`}
                                aria-label={`Delete @${u.username}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
