import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import type {
  AuthStatus,
  AuthUser,
  LoginResponse,
  PasskeyInfo,
  SessionInfo,
  TotpSetupData,
  UserRole,
} from '../types';

async function authJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${resp.status})`);
  }
  return data as T;
}

export function isWebAuthnSupported(): boolean {
  return browserSupportsWebAuthn();
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  return authJson<AuthStatus>('/api/auth/status');
}

export async function completeInitialSetup(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ user: AuthUser; claimedLogs: number }> {
  return authJson<{ user: AuthUser; claimedLogs: number }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerAccount(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginWithPassword(username: string, password: string): Promise<LoginResponse> {
  return authJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function verifyLoginTotp(
  challengeId: string,
  code: string
): Promise<{ user: AuthUser; usedRecoveryCode: boolean }> {
  return authJson<{ user: AuthUser; usedRecoveryCode: boolean }>('/api/auth/login/totp', {
    method: 'POST',
    body: JSON.stringify({ challengeId, code }),
  });
}

export async function verifyLoginWithSecurityKey(challengeId: string): Promise<{ user: AuthUser }> {
  if (!browserSupportsWebAuthn()) {
    throw new Error('This browser does not support Passkeys or FIDO2 security keys.');
  }
  const { options, webauthnChallengeId } = await authJson<{
    options: PublicKeyCredentialRequestOptionsJSON;
    webauthnChallengeId: string;
  }>('/api/auth/webauthn/2fa/options', {
    method: 'POST',
    body: JSON.stringify({ challengeId }),
  });

  const response = await startAuthentication({ optionsJSON: options });
  return authJson<{ user: AuthUser }>('/api/auth/webauthn/2fa/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeId, webauthnChallengeId, response }),
  });
}

export async function loginWithPasskey(username?: string): Promise<{ user: AuthUser }> {
  if (!browserSupportsWebAuthn()) {
    throw new Error('This browser does not support Passkeys or FIDO2 security keys.');
  }
  const { options, challengeId } = await authJson<{
    options: PublicKeyCredentialRequestOptionsJSON;
    challengeId: string;
  }>('/api/auth/webauthn/login/options', {
    method: 'POST',
    body: JSON.stringify(username?.trim() ? { username: username.trim() } : {}),
  });

  const response = await startAuthentication({ optionsJSON: options });
  return authJson<{ user: AuthUser }>('/api/auth/webauthn/login/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeId, response }),
  });
}

export async function approveAppLogin(requestId: string): Promise<void> {
  await authJson<{ approved: boolean }>('/api/auth/app-login/approve', {
    method: 'POST',
    body: JSON.stringify({ requestId }),
  });
}

export async function logoutSession(): Promise<void> {
  await authJson<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchAccountDetails(): Promise<{
  user: AuthUser;
  passkeys: PasskeyInfo[];
  sessions: SessionInfo[];
}> {
  return authJson<{
    user: AuthUser;
    passkeys: PasskeyInfo[];
    sessions: SessionInfo[];
  }>('/api/auth/me');
}

export async function updateProfile(payload: {
  displayName?: string;
  bio?: string;
  annualGoal?: number;
}): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await authJson<{ updated: boolean }>('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function revokeSession(sessionId: string): Promise<void> {
  await authJson<{ deleted: boolean }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function startTotpSetup(): Promise<TotpSetupData> {
  return authJson<TotpSetupData>('/api/auth/totp/setup', { method: 'POST' });
}

export async function enableTotp(
  code: string
): Promise<{ user: AuthUser; recoveryCodes: string[] }> {
  return authJson<{ user: AuthUser; recoveryCodes: string[] }>('/api/auth/totp/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function disableTotp(payload: {
  password?: string;
  code?: string;
}): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>('/api/auth/totp/disable', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function enrollWebAuthnKey(
  keyType: 'passkey' | 'security_key',
  name: string
): Promise<{ passkey: PasskeyInfo; user: AuthUser }> {
  if (!browserSupportsWebAuthn()) {
    throw new Error('This browser does not support Passkeys or FIDO2 security keys.');
  }
  const { options, challengeId } = await authJson<{
    options: PublicKeyCredentialCreationOptionsJSON;
    challengeId: string;
  }>('/api/auth/webauthn/register/options', {
    method: 'POST',
    body: JSON.stringify({ keyType }),
  });

  const response = await startRegistration({ optionsJSON: options });
  return authJson<{ passkey: PasskeyInfo; user: AuthUser }>('/api/auth/webauthn/register/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeId, keyType, name: name.trim(), response }),
  });
}

export async function deleteWebAuthnKey(keyId: string): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>(
    `/api/auth/webauthn/keys/${encodeURIComponent(keyId)}`,
    { method: 'DELETE' }
  );
}

// Admin User Management
export async function fetchAdminUsers(): Promise<{
  users: AuthUser[];
  allowSelfRegistration: boolean;
}> {
  return authJson<{ users: AuthUser[]; allowSelfRegistration: boolean }>('/api/admin/users');
}

export async function adminCreateUser(payload: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminUpdateUser(
  userId: string,
  payload: {
    displayName?: string;
    role?: UserRole;
    disabled?: boolean;
    newPassword?: string;
  }
): Promise<{ user: AuthUser }> {
  return authJson<{ user: AuthUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await authJson<{ deleted: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}
