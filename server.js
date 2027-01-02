import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {
  clearSessionCookie,
  createRateLimiter,
  createTotpEnrollment,
  extractSessionToken,
  generateOpaqueToken,
  generateRecoveryCodes,
  hashPassword,
  resolveWebAuthnContext,
  SESSION_TTL_SECONDS,
  setSessionCookie,
  sha256Hex,
  verifyAndConsumeRecoveryCode,
  verifyPassword,
  verifyTotpCode,
} from './auth.js';
import {
  adminDeleteUser,
  adminUpdateUser,
  approveAppLoginRequest,
  consumeAppLoginRequest,
  consumeAuthChallenge,
  createAppLoginRequest,
  createAuthChallenge,
  createMovieLog,
  createPasskey,
  createSession,
  createUser,
  deleteMovieLog,
  deleteOtherUserSessions,
  deletePasskey,
  deleteSessionById,
  deleteSessionByTokenHash,
  disableTotp,
  enableTotp,
  findNonRewatchDuplicateGroups,
  getAllowSelfRegistration,
  getAuthChallenge,
  getDatabasePath,
  getEffectiveGoogleMapsKey,
  getEffectiveTmdbKey,
  getOrphanLogCount,
  getPasskeyById,
  getSessionWithUser,
  getTicketFileForUser,
  getTicketsDir,
  getUserById,
  getUserByUsername,
  getUserRecoveryHashes,
  getUserSettings,
  importMovieLogs,
  importMovieLogsDetailed,
  listMovieLogs,
  listUserPasskeys,
  listUserSessions,
  listUsersWithStats,
  needsInitialSetup,
  normalizeFilmTitle,
  removeNonRewatchDuplicates,
  renamePasskey,
  saveTicketFile,
  saveUserSettings,
  setPendingTotpSecret,
  toPublicPasskey,
  toPublicUser,
  updateMovieLog,
  updateMovieLogMetadata,
  updatePasskeyUsage,
  updateRecoveryCodes,
  updateUserPassword,
  updateUserProfile,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(__dirname, '.env'));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

const GOOGLE_PLACES_BASE = 'https://places.googleapis.com/v1';
const GOOGLE_MAPS_SOLUTION_ID = 'gmp_git_agentskills_v1';
const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,256}$/;

const authRateLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 25 });
// Dummy scrypt hash used when username is not found to prevent timing-based user enumeration
const DUMMY_PASSWORD_HASH = hashPassword('celluloid-dummy-timing-guard-password');

function getClientIp(req) {
  return (
    (req.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    ''
  );
}

function issueUserSession(req, res, userRow) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  createSession({
    tokenHash,
    userId: userRow.id,
    userAgent: req.get('user-agent') || '',
    ipAddress: getClientIp(req),
    ttlSeconds: SESSION_TTL_SECONDS,
  });
  setSessionCookie(res, req, rawToken);
  return rawToken;
}

function attachAuth(req, _res, next) {
  const rawToken = extractSessionToken(req);
  if (rawToken) {
    const tokenHash = sha256Hex(rawToken);
    const resolved = getSessionWithUser(tokenHash);
    if (resolved) {
      req.user = resolved.user;
      req.session = resolved.session;
      req.sessionTokenHash = tokenHash;
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  return next();
}

app.use(attachAuth);

function getTmdbAuth(key) {
  const trimmed = typeof key === 'string' ? key.trim() : '';
  if (!trimmed) return null;
  const isBearer = trimmed.includes('.') || trimmed.length > 60;
  return { token: trimmed, isBearer };
}

async function tmdbFetch(endpoint, auth, params = {}) {
  const url = new URL(`${TMDB_BASE}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  const headers = { Accept: 'application/json' };
  if (auth.isBearer) {
    headers.Authorization = `Bearer ${auth.token}`;
  } else {
    url.searchParams.set('api_key', auth.token);
  }
  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`TMDB ${resp.status}: ${text.slice(0, 140)}`);
  }
  return resp.json();
}

async function searchItunesMovies(query) {
  const url = new URL('https://itunes.apple.com/search');
  url.searchParams.set('term', query);
  url.searchParams.set('media', 'movie');
  url.searchParams.set('entity', 'movie');
  url.searchParams.set('limit', '12');

  const resp = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Catalog search returned ${resp.status}`);
  }
  const data = await resp.json();
  const items = Array.isArray(data.results) ? data.results : [];

  return items.map((item) => {
    const releaseYear = item.releaseDate
      ? Number.parseInt(String(item.releaseDate).slice(0, 4), 10) || 0
      : 0;
    const rawArt = typeof item.artworkUrl100 === 'string' ? item.artworkUrl100 : '';
    const posterUrl = rawArt
      ? rawArt.replace(/100x100bb\.(jpg|png|webp)$/i, '600x900bb.jpg')
      : '';
    const runtimeMinutes = item.trackTimeMillis
      ? Math.round(Number(item.trackTimeMillis) / 60000)
      : 0;

    return {
      source: 'catalog',
      tmdbId: 0,
      externalId: String(item.trackId ?? ''),
      title: String(item.trackName ?? '').trim(),
      releaseYear,
      director: String(item.artistName ?? '').trim(),
      posterUrl,
      backdropUrl: '',
      runtimeMinutes: Number.isFinite(runtimeMinutes) ? runtimeMinutes : 0,
      genres: item.primaryGenreName ? [String(item.primaryGenreName)] : [],
      overview: String(item.longDescription ?? item.shortDescription ?? '').trim(),
    };
  });
}

// ============================================================================
// Health & Authentication Status
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'celluloid',
    storage: 'sqlite',
    multiUser: true,
    needsSetup: needsInitialSetup(),
  });
});

app.get('/api/auth/status', (req, res) => {
  const setup = needsInitialSetup();
  res.json({
    needsSetup: setup,
    orphanLogCount: setup ? getOrphanLogCount() : 0,
    allowSelfRegistration: !setup && getAllowSelfRegistration(),
    authenticated: Boolean(req.user),
    user: req.user ? toPublicUser(req.user) : null,
  });
});

// First-time Owner Admin account setup (automatically claims any existing logs)
app.post('/api/auth/setup', authRateLimit, (req, res) => {
  if (!needsInitialSetup()) {
    return res.status(409).json({ error: 'Initial setup is already complete. Please sign in.' });
  }
  try {
    const passwordHash = hashPassword(req.body?.password);
    const { user, claimedLogs } = createUser({
      username: req.body?.username,
      displayName: req.body?.displayName,
      bio: req.body?.bio || '',
      passwordHash,
      role: 'admin',
      claimOrphanLogs: true,
    });
    const token = issueUserSession(req, res, user);
    return res.status(201).json({
      user: toPublicUser(user),
      token,
      claimedLogs,
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Setup failed.' });
  }
});

// Optional self-registration (only when enabled by an admin)
app.post('/api/auth/register', authRateLimit, (req, res) => {
  if (needsInitialSetup()) {
    return res.status(400).json({ error: 'Initial owner setup must be completed first.' });
  }
  if (!getAllowSelfRegistration()) {
    return res.status(403).json({
      error: 'Self-registration is disabled on this server. Ask an administrator to create your account.',
    });
  }
  try {
    const passwordHash = hashPassword(req.body?.password);
    const { user } = createUser({
      username: req.body?.username,
      displayName: req.body?.displayName,
      bio: req.body?.bio || '',
      passwordHash,
      role: 'member',
      claimOrphanLogs: false,
    });
    const token = issueUserSession(req, res, user);
    return res.status(201).json({
      user: toPublicUser(user),
      token,
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

// Password login (step 1 — triggers 2FA if user has TOTP or Passkey/FIDO2 keys enabled)
app.post('/api/auth/login', authRateLimit, (req, res) => {
  const username = String(req.body?.username ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const user = getUserByUsername(username);
  if (!user) {
    verifyPassword(password, DUMMY_PASSWORD_HASH);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  if (user.disabled) {
    return res.status(403).json({ error: 'This account has been disabled by an administrator.' });
  }

  const valid = verifyPassword(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const keys = listUserPasskeys(user.id);
  const hasTotp = Boolean(user.totp_enabled && user.totp_secret);
  const hasWebAuthn = keys.length > 0;

  if (hasTotp || hasWebAuthn) {
    const { id: challengeId } = createAuthChallenge({
      kind: 'login_2fa',
      userId: user.id,
      challenge: generateOpaqueToken(24),
      meta: { hasTotp, hasWebAuthn },
      ttlSeconds: 300,
    });
    return res.json({
      requires2fa: true,
      challengeId,
      methods: {
        totp: hasTotp,
        webauthn: hasWebAuthn,
      },
      user: {
        username: user.username,
        displayName: user.display_name,
      },
    });
  }

  const token = issueUserSession(req, res, user);
  return res.json({
    requires2fa: false,
    user: toPublicUser(user),
    token,
  });
});

// Password login step 2A: TOTP 6-digit code OR single-use Recovery Code
app.post('/api/auth/login/totp', authRateLimit, (req, res) => {
  const challengeId = String(req.body?.challengeId ?? '').trim();
  const code = String(req.body?.code ?? '').trim();
  if (!challengeId || !code) {
    return res.status(400).json({ error: 'Verification code is required.' });
  }

  const challenge = getAuthChallenge(challengeId);
  if (!challenge || challenge.kind !== 'login_2fa') {
    return res.status(400).json({ error: 'Login challenge expired. Please sign in again.' });
  }

  const user = getUserById(challenge.userId);
  if (!user || user.disabled || !user.totp_enabled || !user.totp_secret) {
    return res.status(401).json({ error: 'Two-factor verification unavailable for this account.' });
  }

  let usedRecoveryCode = false;
  let valid = verifyTotpCode(user.totp_secret, code);
  if (!valid) {
    const hashes = getUserRecoveryHashes(user);
    const recovery = verifyAndConsumeRecoveryCode(code, hashes);
    if (recovery.matched) {
      valid = true;
      usedRecoveryCode = true;
      updateRecoveryCodes(user.id, recovery.remainingHashes);
    }
  }

  if (!valid) {
    return res.status(401).json({ error: 'Invalid authenticator or recovery code.' });
  }

  consumeAuthChallenge(challengeId);
  const refreshedUser = getUserById(user.id);
  const token = issueUserSession(req, res, refreshedUser);
  return res.json({
    user: toPublicUser(refreshedUser),
    token,
    usedRecoveryCode,
  });
});

// Password login step 2B: FIDO2 Security Key / Passkey as Second Factor
app.post('/api/auth/webauthn/2fa/options', authRateLimit, async (req, res) => {
  const challengeId = String(req.body?.challengeId ?? '').trim();
  const loginChallenge = getAuthChallenge(challengeId);
  if (!loginChallenge || loginChallenge.kind !== 'login_2fa') {
    return res.status(400).json({ error: 'Login challenge expired. Please sign in again.' });
  }
  const user = getUserById(loginChallenge.userId);
  if (!user || user.disabled) {
    return res.status(401).json({ error: 'Account unavailable.' });
  }
  const keys = listUserPasskeys(user.id);
  if (keys.length === 0) {
    return res.status(400).json({ error: 'No passkeys or FIDO2 keys registered on this account.' });
  }

  try {
    const ctx = resolveWebAuthnContext(req);
    const options = await generateAuthenticationOptions({
      rpID: ctx.rpID,
      userVerification: 'preferred',
      allowCredentials: keys.map((k) => ({
        id: k.id,
        transports: k.transports,
      })),
    });
    const { id: webauthnChallengeId } = createAuthChallenge({
      kind: 'webauthn_2fa',
      userId: user.id,
      challenge: options.challenge,
      meta: { loginChallengeId: challengeId, rpID: ctx.rpID, origin: ctx.origin },
      ttlSeconds: 300,
    });
    return res.json({ options, webauthnChallengeId });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not start FIDO2 verification.',
    });
  }
});

app.post('/api/auth/webauthn/2fa/verify', authRateLimit, async (req, res) => {
  const challengeId = String(req.body?.challengeId ?? '').trim();
  const webauthnChallengeId = String(req.body?.webauthnChallengeId ?? '').trim();
  const response = req.body?.response;

  const loginChallenge = getAuthChallenge(challengeId);
  const waChallenge = consumeAuthChallenge(webauthnChallengeId);
  if (
    !loginChallenge ||
    loginChallenge.kind !== 'login_2fa' ||
    !waChallenge ||
    waChallenge.kind !== 'webauthn_2fa' ||
    waChallenge.meta?.loginChallengeId !== challengeId ||
    !response?.id
  ) {
    return res.status(400).json({ error: 'Security key challenge expired. Please try again.' });
  }

  const passkey = getPasskeyById(response.id);
  if (!passkey || passkey.userId !== loginChallenge.userId) {
    return res.status(401).json({ error: 'Security key is not registered to this account.' });
  }

  const user = getUserById(passkey.userId);
  if (!user || user.disabled) {
    return res.status(403).json({ error: 'Account is disabled.' });
  }

  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: waChallenge.challenge,
      expectedOrigin: waChallenge.meta.origin,
      expectedRPID: waChallenge.meta.rpID,
      requireUserVerification: false,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });

    if (!verification.verified) {
      return res.status(401).json({ error: 'Security key verification failed.' });
    }

    updatePasskeyUsage(
      passkey.id,
      verification.authenticationInfo.newCounter,
      verification.authenticationInfo.credentialBackedUp
    );
    consumeAuthChallenge(challengeId);
    const token = issueUserSession(req, res, user);
    return res.json({ user: toPublicUser(user), token });
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Security key verification failed.',
    });
  }
});

// Passwordless Passkey / FIDO2 Security Key Sign-In
app.post('/api/auth/webauthn/login/options', authRateLimit, async (req, res) => {
  const rawUsername = String(req.body?.username ?? '').trim().toLowerCase();
  let allowCredentials = [];
  let userId = '';

  if (rawUsername) {
    const user = getUserByUsername(rawUsername);
    if (!user || user.disabled) {
      return res.status(404).json({ error: 'No active account found with that username.' });
    }
    const keys = listUserPasskeys(user.id);
    if (keys.length === 0) {
      return res.status(400).json({
        error: 'That account has no passkeys or FIDO2 security keys registered yet.',
      });
    }
    userId = user.id;
    allowCredentials = keys.map((k) => ({
      id: k.id,
      transports: k.transports,
    }));
  }

  try {
    const ctx = resolveWebAuthnContext(req);
    const options = await generateAuthenticationOptions({
      rpID: ctx.rpID,
      userVerification: 'preferred',
      ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
    });
    const { id: challengeId } = createAuthChallenge({
      kind: 'webauthn_auth',
      userId,
      challenge: options.challenge,
      meta: { rpID: ctx.rpID, origin: ctx.origin },
      ttlSeconds: 300,
    });
    return res.json({ options, challengeId });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not start passkey sign-in.',
    });
  }
});

app.post('/api/auth/webauthn/login/verify', authRateLimit, async (req, res) => {
  const challengeId = String(req.body?.challengeId ?? '').trim();
  const response = req.body?.response;
  const challenge = consumeAuthChallenge(challengeId);

  if (!challenge || challenge.kind !== 'webauthn_auth' || !response?.id) {
    return res.status(400).json({ error: 'Passkey sign-in expired. Please try again.' });
  }

  const passkey = getPasskeyById(response.id);
  if (!passkey) {
    return res.status(401).json({ error: 'Unrecognized passkey or FIDO2 security key.' });
  }
  if (challenge.userId && passkey.userId !== challenge.userId) {
    return res.status(401).json({ error: 'That key does not belong to the requested account.' });
  }

  const user = getUserById(passkey.userId);
  if (!user || user.disabled) {
    return res.status(403).json({ error: 'This account is disabled.' });
  }

  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.meta.origin,
      expectedRPID: challenge.meta.rpID,
      requireUserVerification: false,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });

    if (!verification.verified) {
      return res.status(401).json({ error: 'Passkey verification failed.' });
    }

    updatePasskeyUsage(
      passkey.id,
      verification.authenticationInfo.newCounter,
      verification.authenticationInfo.credentialBackedUp
    );
    const token = issueUserSession(req, res, user);
    return res.json({ user: toPublicUser(user), token });
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Passkey verification failed.',
    });
  }
});

// Android Browser-Handoff Passkey / FIDO2 Sign-In
app.post('/api/auth/app-login/start', authRateLimit, (_req, res) => {
  const pollSecret = generateOpaqueToken(32);
  const { id: requestId, expiresAt } = createAppLoginRequest(sha256Hex(pollSecret), 600);
  res.status(201).json({ requestId, pollSecret, expiresAt });
});

app.post('/api/auth/app-login/approve', requireAuth, (req, res) => {
  const requestId = String(req.body?.requestId ?? '').trim();
  if (!requestId) {
    return res.status(400).json({ error: 'Missing request ID.' });
  }
  const ok = approveAppLoginRequest(requestId, req.user.id);
  if (!ok) {
    return res.status(400).json({ error: 'App login request expired or already used.' });
  }
  return res.json({ approved: true });
});

app.post('/api/auth/app-login/exchange', (req, res) => {
  const requestId = String(req.body?.requestId ?? '').trim();
  const pollSecret = String(req.body?.pollSecret ?? '').trim();
  if (!requestId || !pollSecret) {
    return res.status(400).json({ error: 'Missing app login parameters.' });
  }
  const result = consumeAppLoginRequest(requestId, sha256Hex(pollSecret));
  if (result.status === 'pending') {
    return res.json({ status: 'pending' });
  }
  if (result.status === 'approved' && result.userId) {
    const user = getUserById(result.userId);
    if (!user || user.disabled) {
      return res.status(403).json({ error: 'Account unavailable.' });
    }
    const token = issueUserSession(req, res, user);
    return res.json({
      status: 'approved',
      token,
      user: toPublicUser(user),
    });
  }
  return res.status(400).json({ error: 'App login request expired or invalid.' });
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  if (req.sessionTokenHash) {
    deleteSessionByTokenHash(req.sessionTokenHash);
  }
  clearSessionCookie(res, req);
  res.json({ loggedOut: true });
});

// ============================================================================
// Authenticated User Profile, TOTP 2FA, Passkey/FIDO2 Keys & Sessions
// ============================================================================

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    user: toPublicUser(req.user),
    passkeys: listUserPasskeys(req.user.id).map(toPublicPasskey),
    sessions: listUserSessions(req.user.id, req.sessionTokenHash),
  });
});

app.put('/api/auth/profile', requireAuth, (req, res) => {
  const updated = updateUserProfile(req.user.id, {
    displayName: req.body?.displayName,
    bio: req.body?.bio,
    annualGoal: req.body?.annualGoal,
  });
  res.json({ user: toPublicUser(updated) });
});

app.post('/api/auth/password', requireAuth, (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');
  if (!verifyPassword(currentPassword, req.user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  try {
    const nextHash = hashPassword(newPassword);
    updateUserPassword(req.user.id, nextHash);
    deleteOtherUserSessions(req.user.id, req.sessionTokenHash);
    return res.json({ updated: true });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not update password.',
    });
  }
});

app.delete('/api/auth/sessions/:id', requireAuth, (req, res) => {
  const deleted = deleteSessionById(req.params.id, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  return res.json({ deleted: true });
});

// TOTP 2FA Setup, Enable & Disable
app.post('/api/auth/totp/setup', requireAuth, async (req, res) => {
  try {
    const enrollment = await createTotpEnrollment(req.user.username);
    setPendingTotpSecret(req.user.id, enrollment.secretBase32);
    return res.json({
      qrDataUrl: enrollment.qrDataUrl,
      manualSecret: enrollment.secretBase32,
      otpauthUri: enrollment.otpauthUri,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not initialize TOTP setup.',
    });
  }
});

app.post('/api/auth/totp/enable', requireAuth, (req, res) => {
  const code = String(req.body?.code ?? '').trim();
  const pendingSecret = req.user.totp_pending_secret;
  if (!pendingSecret) {
    return res.status(400).json({ error: 'Start TOTP setup first to generate a secret key.' });
  }
  if (!verifyTotpCode(pendingSecret, code)) {
    return res.status(400).json({
      error: 'Code did not match. Check your authenticator app time sync and try the current 6-digit code.',
    });
  }
  const { plaintext, hashes } = generateRecoveryCodes(8);
  const updated = enableTotp(req.user.id, pendingSecret, hashes);
  return res.json({
    user: toPublicUser(updated),
    recoveryCodes: plaintext,
  });
});

app.post('/api/auth/totp/disable', requireAuth, (req, res) => {
  const password = String(req.body?.password ?? '');
  const code = String(req.body?.code ?? '').trim();
  const passwordOk = password ? verifyPassword(password, req.user.password_hash) : false;
  const totpOk = code && req.user.totp_secret ? verifyTotpCode(req.user.totp_secret, code) : false;

  if (!passwordOk && !totpOk) {
    return res.status(401).json({
      error: 'Confirm with your current password or a valid 6-digit authenticator code to disable TOTP.',
    });
  }
  const updated = disableTotp(req.user.id);
  return res.json({ user: toPublicUser(updated) });
});

// Passkey & FIDO2 Security Key Enrollment / Management
app.post('/api/auth/webauthn/register/options', requireAuth, async (req, res) => {
  const keyType = req.body?.keyType === 'security_key' ? 'security_key' : 'passkey';
  try {
    const ctx = resolveWebAuthnContext(req);
    const existingKeys = listUserPasskeys(req.user.id);
    const options = await generateRegistrationOptions({
      rpName: ctx.rpName,
      rpID: ctx.rpID,
      userName: req.user.username,
      userDisplayName: req.user.display_name,
      userID: new Uint8Array(Buffer.from(req.user.id, 'utf8')),
      attestationType: 'none',
      excludeCredentials: existingKeys.map((k) => ({
        id: k.id,
        transports: k.transports,
      })),
      authenticatorSelection: {
        authenticatorAttachment: keyType === 'security_key' ? 'cross-platform' : 'platform',
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });
    const { id: challengeId } = createAuthChallenge({
      kind: 'webauthn_reg',
      userId: req.user.id,
      challenge: options.challenge,
      meta: { keyType, rpID: ctx.rpID, origin: ctx.origin },
      ttlSeconds: 300,
    });
    return res.json({ options, challengeId });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not start Passkey / FIDO2 registration.',
    });
  }
});

app.post('/api/auth/webauthn/register/verify', requireAuth, async (req, res) => {
  const challengeId = String(req.body?.challengeId ?? '').trim();
  const response = req.body?.response;
  const challenge = consumeAuthChallenge(challengeId);

  if (
    !challenge ||
    challenge.kind !== 'webauthn_reg' ||
    challenge.userId !== req.user.id ||
    !response
  ) {
    return res.status(400).json({ error: 'Registration challenge expired. Please try again.' });
  }

  try {
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.meta.origin,
      expectedRPID: challenge.meta.rpID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: 'Could not verify Passkey / FIDO2 key registration.' });
    }

    const { credential, credentialDeviceType, credentialBackedUp, aaguid } =
      verification.registrationInfo;
    const keyType = challenge.meta?.keyType === 'security_key' ? 'security_key' : 'passkey';
    const defaultLabel =
      keyType === 'security_key'
        ? `FIDO2 Security Key (${new Date().toISOString().slice(0, 10)})`
        : `Passkey (${new Date().toISOString().slice(0, 10)})`;
    const customName = String(req.body?.name ?? '').trim() || defaultLabel;

    const stored = createPasskey({
      id: credential.id,
      userId: req.user.id,
      name: customName,
      keyType,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter,
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      transports: credential.transports || response?.response?.transports || [],
      aaguid: typeof aaguid === 'string' ? aaguid : '',
    });

    return res.status(201).json({
      passkey: toPublicPasskey(stored),
      user: toPublicUser(getUserById(req.user.id)),
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Passkey / FIDO2 registration failed.',
    });
  }
});

app.patch('/api/auth/webauthn/keys/:id', requireAuth, (req, res) => {
  try {
    const updated = renamePasskey(req.params.id, req.user.id, req.body?.name);
    if (!updated) return res.status(404).json({ error: 'Key not found.' });
    return res.json({ updated: true });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Rename failed.' });
  }
});

app.delete('/api/auth/webauthn/keys/:id', requireAuth, (req, res) => {
  const deleted = deletePasskey(req.params.id, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Key not found.' });
  }
  return res.json({
    deleted: true,
    user: toPublicUser(getUserById(req.user.id)),
  });
});

// ============================================================================
// Admin User Management
// ============================================================================

app.get('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    users: listUsersWithStats(),
    allowSelfRegistration: getAllowSelfRegistration(),
  });
});

app.post('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  try {
    const passwordHash = hashPassword(req.body?.password);
    const { user } = createUser({
      username: req.body?.username,
      displayName: req.body?.displayName,
      bio: req.body?.bio || '',
      passwordHash,
      role: req.body?.role === 'admin' ? 'admin' : 'member',
      annualGoal: req.body?.annualGoal ?? 52,
      claimOrphanLogs: false,
    });
    return res.status(201).json({ user: toPublicUser(user) });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not create user.',
    });
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  try {
    const passwordHash =
      typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0
        ? hashPassword(req.body.newPassword)
        : undefined;
    const updated = adminUpdateUser(req.params.id, {
      displayName: req.body?.displayName,
      role: req.body?.role,
      disabled: req.body?.disabled,
      passwordHash,
    });
    return res.json({ user: updated });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not update user.',
    });
  }
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  try {
    adminDeleteUser(req.params.id, req.user.id);
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not delete user.',
    });
  }
});

// ============================================================================
// Watch Logs CRUD (strictly scoped to the authenticated user)
// ============================================================================

app.get('/api/logs', requireAuth, (req, res) => {
  const yearParam = req.query.year ? Number.parseInt(String(req.query.year), 10) : null;
  const logs = listMovieLogs(req.user.id, Number.isInteger(yearParam) ? yearParam : null);
  res.json({ logs });
});

app.post('/api/logs', requireAuth, (req, res) => {
  try {
    const log = createMovieLog(req.user.id, req.body);
    res.status(201).json({ log });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid movie log' });
  }
});

app.post('/api/logs/import', requireAuth, (req, res) => {
  const items = Array.isArray(req.body?.logs) ? req.body.logs : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'No movie entries provided for import' });
  }
  const skipDuplicates = Boolean(req.body?.skipDuplicates);
  try {
    const { created, skipped } = importMovieLogsDetailed(req.user.id, items, { skipDuplicates });
    res.status(201).json({ imported: created.length, skipped, logs: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed' });
  }
});

// ============================================================================
// Archive Maintenance — Duplicate Detection (Preserves Rewatches) & Metadata Scan
// ============================================================================

app.get('/api/logs/duplicates', requireAuth, (req, res) => {
  res.json(findNonRewatchDuplicateGroups(req.user.id));
});

app.post('/api/logs/duplicates/remove', requireAuth, (req, res) => {
  const mergeMetadata = req.body?.mergeMetadata !== false;
  try {
    const result = removeNonRewatchDuplicates(req.user.id, { mergeMetadata });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not remove duplicate entries.',
    });
  }
});

function pickBestMovieCandidate(results, targetTitle, targetYear) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const normTarget = normalizeFilmTitle(targetTitle);
  let best = null;
  let bestScore = -1;

  for (const item of results) {
    const itemTitle = String(item.title ?? item.original_title ?? '').trim();
    const normItem = normalizeFilmTitle(itemTitle);
    const itemYear =
      typeof item.releaseYear === 'number'
        ? item.releaseYear
        : item.release_date
        ? Number.parseInt(String(item.release_date).slice(0, 4), 10) || 0
        : 0;

    let score = 0;
    if (normItem && normItem === normTarget) {
      score += 100;
    } else if (normItem && normTarget && (normItem.includes(normTarget) || normTarget.includes(normItem))) {
      score += 35;
    }
    if (targetYear > 0 && itemYear > 0) {
      const diff = Math.abs(itemYear - targetYear);
      if (diff === 0) score += 60;
      else if (diff === 1) score += 25;
      else if (diff <= 2) score += 8;
      else score -= 15;
    }
    if (item.poster_path || item.posterUrl) score += 12;
    if (typeof item.popularity === 'number' && Number.isFinite(item.popularity)) {
      score += Math.min(10, item.popularity / 15);
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore >= 20 ? best : results[0];
}

async function fetchEnrichedMetadata(log, tmdbAuth) {
  if (tmdbAuth) {
    let movieId = Number(log.tmdbId) || 0;
    if (!movieId) {
      let searchData = await tmdbFetch('/search/movie', tmdbAuth, {
        query: log.title,
        include_adult: 'false',
        language: 'en-US',
        page: '1',
        ...(log.releaseYear > 0 ? { year: String(log.releaseYear) } : {}),
      });
      let candidates = Array.isArray(searchData.results) ? searchData.results : [];
      if (candidates.length === 0 && log.releaseYear > 0) {
        searchData = await tmdbFetch('/search/movie', tmdbAuth, {
          query: log.title,
          include_adult: 'false',
          language: 'en-US',
          page: '1',
        });
        candidates = Array.isArray(searchData.results) ? searchData.results : [];
      }
      const match = pickBestMovieCandidate(candidates, log.title, log.releaseYear);
      if (!match || !match.id) return null;
      movieId = Number(match.id) || 0;
    }

    if (!movieId) return null;
    const detail = await tmdbFetch(`/movie/${movieId}`, tmdbAuth, {
      append_to_response: 'credits',
      language: 'en-US',
    });
    const crew = Array.isArray(detail.credits?.crew) ? detail.credits.crew : [];
    const directors = crew
      .filter((person) => person.job === 'Director' && person.name)
      .map((person) => person.name);

    return {
      tmdbId: Number(detail.id) || movieId,
      releaseYear: detail.release_date
        ? Number.parseInt(String(detail.release_date).slice(0, 4), 10) || 0
        : 0,
      director: directors.slice(0, 2).join(', '),
      posterUrl: detail.poster_path ? `${TMDB_IMG_POSTER}${detail.poster_path}` : '',
      backdropUrl: detail.backdrop_path ? `${TMDB_IMG_BACKDROP}${detail.backdrop_path}` : '',
      runtimeMinutes: Number.isInteger(detail.runtime) ? detail.runtime : 0,
      genres: Array.isArray(detail.genres)
        ? detail.genres.map((g) => String(g.name ?? '')).filter(Boolean).slice(0, 6)
        : [],
    };
  }

  const results = await searchItunesMovies(log.title);
  const match = pickBestMovieCandidate(results, log.title, log.releaseYear);
  if (!match) return null;
  return {
    tmdbId: 0,
    releaseYear: match.releaseYear || 0,
    director: match.director || '',
    posterUrl: match.posterUrl || '',
    backdropUrl: match.backdropUrl || '',
    runtimeMinutes: match.runtimeMinutes || 0,
    genres: Array.isArray(match.genres) ? match.genres : [],
  };
}

function logNeedsMetadata(log) {
  return (
    !log.posterUrl ||
    !log.backdropUrl ||
    !log.director ||
    !log.runtimeMinutes ||
    !Array.isArray(log.genres) ||
    log.genres.length === 0 ||
    !log.tmdbId
  );
}

app.post('/api/logs/enrich', requireAuth, async (req, res) => {
  const forceAll = Boolean(req.body?.forceAll);
  const tmdbAuth = getTmdbAuth(getEffectiveTmdbKey(req.get('x-tmdb-key') || ''));
  const source = tmdbAuth ? 'tmdb' : 'catalog';

  const allLogs = listMovieLogs(req.user.id);
  const targets = forceAll ? allLogs : allLogs.filter(logNeedsMetadata);

  if (targets.length === 0) {
    return res.json({
      scanned: 0,
      updated: 0,
      unchanged: 0,
      failed: 0,
      source,
      failures: [],
      logs: allLogs,
    });
  }

  const lookupCache = new Map();
  let updated = 0;
  let unchanged = 0;
  const failures = [];

  // Deduplicate lookup keys first so rewatches or repeated entries share one API call
  const uniqueKeys = [];
  const keyToSampleLog = new Map();
  for (const log of targets) {
    const key =
      log.tmdbId > 0
        ? `tmdb:${log.tmdbId}`
        : `${normalizeFilmTitle(log.title)}|${log.releaseYear || 0}`;
    if (!keyToSampleLog.has(key)) {
      keyToSampleLog.set(key, log);
      uniqueKeys.push(key);
    }
  }

  const CONCURRENCY = 4;
  let cursor = 0;
  async function worker() {
    while (cursor < uniqueKeys.length) {
      const idx = cursor++;
      const key = uniqueKeys[idx];
      const sampleLog = keyToSampleLog.get(key);
      try {
        const meta = await fetchEnrichedMetadata(sampleLog, tmdbAuth);
        lookupCache.set(key, { ok: true, meta });
      } catch (err) {
        lookupCache.set(key, {
          ok: false,
          error: err instanceof Error ? err.message : 'Metadata lookup failed',
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, uniqueKeys.length) }, () => worker())
  );

  for (const log of targets) {
    const key =
      log.tmdbId > 0
        ? `tmdb:${log.tmdbId}`
        : `${normalizeFilmTitle(log.title)}|${log.releaseYear || 0}`;
    const entry = lookupCache.get(key);
    if (!entry || !entry.ok) {
      failures.push({
        id: log.id,
        title: log.title,
        reason: entry?.error || 'Lookup failed',
      });
      continue;
    }
    if (!entry.meta) {
      failures.push({
        id: log.id,
        title: log.title,
        reason: 'No matching film found',
      });
      continue;
    }
    const result = updateMovieLogMetadata(req.user.id, log.id, entry.meta, { force: forceAll });
    if (result?.updated) {
      updated += 1;
    } else {
      unchanged += 1;
    }
  }

  return res.json({
    scanned: targets.length,
    updated,
    unchanged,
    failed: failures.length,
    source,
    failures: failures.slice(0, 20),
    logs: listMovieLogs(req.user.id),
  });
});

app.put('/api/logs/:id', requireAuth, (req, res) => {
  try {
    const updated = updateMovieLog(req.user.id, req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Watch entry not found' });
    }
    res.json({ log: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update entry' });
  }
});

app.delete('/api/logs/:id', requireAuth, (req, res) => {
  const deleted = deleteMovieLog(req.user.id, req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Watch entry not found' });
  }
  res.json({ deleted: true });
});

// ============================================================================
// Ticket Stub Photo Upload & Authenticated Serving (Scrapbook)
// ============================================================================

const TICKET_FILENAME_RE = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;
const MAX_TICKET_BYTES = 8 * 1024 * 1024;

function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

app.post('/api/tickets/upload', requireAuth, (req, res) => {
  const raw = typeof req.body?.imageData === 'string' ? req.body.imageData.trim() : '';
  if (!raw) {
    return res.status(400).json({ error: 'Ticket stub image data is required.' });
  }

  let base64Payload = raw;
  const dataUrlMatch = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (dataUrlMatch) {
    base64Payload = dataUrlMatch[1];
  } else if (raw.startsWith('data:')) {
    return res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
  }

  const buffer = Buffer.from(base64Payload.replace(/\s+/g, ''), 'base64');
  if (!buffer.length || buffer.length > MAX_TICKET_BYTES) {
    return res.status(400).json({
      error: 'Ticket stub image must be a valid image under 8 MB.',
    });
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    return res.status(400).json({
      error: 'File is not a valid JPEG, PNG, or WebP image.',
    });
  }

  const filename = `${crypto.randomUUID()}.${detected.ext}`;
  const targetPath = path.join(getTicketsDir(), filename);
  try {
    fs.writeFileSync(targetPath, buffer);
    saveTicketFile(req.user.id, filename, detected.mime);
    return res.status(201).json({
      ticketStubUrl: `/api/tickets/${filename}`,
    });
  } catch (err) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup error
    }
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to store ticket stub photo.',
    });
  }
});

app.get('/api/tickets/:filename', requireAuth, (req, res) => {
  const filename = String(req.params.filename ?? '').trim().toLowerCase();
  if (!TICKET_FILENAME_RE.test(filename)) {
    return res.status(400).json({ error: 'Invalid ticket image identifier.' });
  }

  const record = getTicketFileForUser(filename, req.user.id);
  if (!record || !fs.existsSync(record.filePath)) {
    return res.status(404).json({ error: 'Ticket stub not found.' });
  }

  res.setHeader('Content-Type', record.mimeType || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(record.filePath);
});

// ============================================================================
// Personal + Server Settings (Admin-only for shared keys & self-registration)
// ============================================================================

app.get('/api/settings', requireAuth, (req, res) => {
  res.json(getUserSettings(req.user));
});

app.put('/api/settings', requireAuth, (req, res) => {
  const updated = saveUserSettings(req.user, {
    annualGoal: req.body?.annualGoal,
    tmdbApiKey: req.body?.tmdbApiKey,
    googleMapsApiKey: req.body?.googleMapsApiKey,
    clearGoogleMapsApiKey: Boolean(req.body?.clearGoogleMapsApiKey),
    allowSelfRegistration:
      typeof req.body?.allowSelfRegistration === 'boolean'
        ? req.body.allowSelfRegistration
        : undefined,
  });
  res.json(updated);
});

// ============================================================================
// Google Maps Places API (New) Theater Proxy (authenticated)
// ============================================================================

async function extractGooglePlacesError(resp) {
  const raw = await resp.text().catch(() => '');
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message;
    const status = parsed?.error?.status;
    if (msg) {
      return status ? `${status}: ${msg}` : msg;
    }
  } catch {
    // fall through to plain text
  }
  return raw
    ? `Google Maps Places API (${resp.status}): ${raw.slice(0, 240)}`
    : `Google Maps Places API returned HTTP ${resp.status}`;
}

app.post('/api/theaters/autocomplete', requireAuth, async (req, res) => {
  const input = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
  if (input.length < 2) {
    return res.json({ suggestions: [] });
  }
  if (input.length > 200) {
    return res.status(400).json({ error: 'Theater search query is too long' });
  }

  const apiKey = getEffectiveGoogleMapsKey();
  if (!apiKey) {
    return res.status(400).json({
      error:
        'Google Maps API key is not configured. Ask an admin to add a server-side key in Settings or set GOOGLE_MAPS_API_KEY.',
    });
  }

  const sessionToken =
    typeof req.body?.sessionToken === 'string' ? req.body.sessionToken.trim().slice(0, 128) : '';

  const body = {
    input,
    includedPrimaryTypes: ['movie_theater'],
    ...(sessionToken ? { sessionToken } : {}),
  };

  try {
    const resp = await fetch(`${GOOGLE_PLACES_BASE}/places:autocomplete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': GOOGLE_MAPS_SOLUTION_ID,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      const errorMessage = await extractGooglePlacesError(resp);
      const status = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
      return res.status(status).json({ error: errorMessage });
    }

    const data = await resp.json();
    const suggestions = (Array.isArray(data?.suggestions) ? data.suggestions : [])
      .map((item) => item?.placePrediction)
      .filter((pred) => pred && typeof pred.placeId === 'string' && PLACE_ID_RE.test(pred.placeId))
      .slice(0, 8)
      .map((pred) => {
        const fullText = String(pred.text?.text ?? '').trim();
        const mainText = String(pred.structuredFormat?.mainText?.text ?? '').trim() || fullText;
        const secondaryText = String(pred.structuredFormat?.secondaryText?.text ?? '').trim();
        return {
          placeId: pred.placeId,
          name: mainText,
          secondaryText,
          fullText: fullText || [mainText, secondaryText].filter(Boolean).join(', '),
        };
      });

    return res.json({ suggestions });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Google Maps theater search failed',
    });
  }
});

app.get('/api/theaters/:placeId', requireAuth, async (req, res) => {
  const placeId = String(req.params.placeId ?? '').trim();
  if (!PLACE_ID_RE.test(placeId)) {
    return res.status(400).json({ error: 'Invalid Google Place ID' });
  }

  const apiKey = getEffectiveGoogleMapsKey();
  if (!apiKey) {
    return res.status(400).json({
      error:
        'Google Maps API key is not configured. Ask an admin to add a server-side key in Settings or set GOOGLE_MAPS_API_KEY.',
    });
  }

  const sessionToken =
    typeof req.query.sessionToken === 'string' ? req.query.sessionToken.trim().slice(0, 128) : '';
  const url = new URL(`${GOOGLE_PLACES_BASE}/places/${encodeURIComponent(placeId)}`);
  if (sessionToken) {
    url.searchParams.set('sessionToken', sessionToken);
  }

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': GOOGLE_MAPS_SOLUTION_ID,
        'X-Goog-FieldMask': 'id,displayName,formattedAddress,googleMapsLinks.placeUri',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      const errorMessage = await extractGooglePlacesError(resp);
      const status = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
      return res.status(status).json({ error: errorMessage });
    }

    const data = await resp.json();
    return res.json({
      placeId: String(data?.id ?? placeId),
      name: String(data?.displayName?.text ?? '').trim(),
      formattedAddress: String(data?.formattedAddress ?? '').trim(),
      mapsUrl: String(data?.googleMapsLinks?.placeUri ?? '').trim(),
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to load theater details from Google Maps',
    });
  }
});

// ============================================================================
// Movie Catalog Search (TMDB if configured, otherwise built-in keyless catalog)
// ============================================================================

app.get('/api/movies/search', requireAuth, async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 1 || query.length > 120) {
    return res.json({ source: 'none', results: [] });
  }

  const tmdbAuth = getTmdbAuth(getEffectiveTmdbKey(req.get('x-tmdb-key') || ''));

  if (tmdbAuth) {
    try {
      const data = await tmdbFetch('/search/movie', tmdbAuth, {
        query,
        include_adult: 'false',
        language: 'en-US',
        page: '1',
      });
      const results = (Array.isArray(data.results) ? data.results : [])
        .slice(0, 12)
        .map((m) => ({
          source: 'tmdb',
          tmdbId: Number(m.id) || 0,
          externalId: String(m.id ?? ''),
          title: String(m.title ?? m.original_title ?? '').trim(),
          releaseYear: m.release_date
            ? Number.parseInt(String(m.release_date).slice(0, 4), 10) || 0
            : 0,
          director: '',
          posterUrl: m.poster_path ? `${TMDB_IMG_POSTER}${m.poster_path}` : '',
          backdropUrl: m.backdrop_path ? `${TMDB_IMG_BACKDROP}${m.backdrop_path}` : '',
          runtimeMinutes: 0,
          genres: [],
          overview: String(m.overview ?? '').trim(),
        }));
      return res.json({ source: 'tmdb', results });
    } catch (err) {
      try {
        const fallback = await searchItunesMovies(query);
        return res.json({
          source: 'catalog',
          warning: err instanceof Error ? err.message : 'TMDB lookup failed; using built-in catalog.',
          results: fallback,
        });
      } catch (fallbackErr) {
        return res.status(502).json({
          error: fallbackErr instanceof Error ? fallbackErr.message : 'Movie search failed',
        });
      }
    }
  }

  try {
    const results = await searchItunesMovies(query);
    return res.json({ source: 'catalog', results });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Movie search failed',
    });
  }
});

app.get('/api/movies/tmdb/:id', requireAuth, async (req, res) => {
  const movieId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: 'Invalid TMDB movie ID' });
  }
  const tmdbAuth = getTmdbAuth(getEffectiveTmdbKey(req.get('x-tmdb-key') || ''));
  if (!tmdbAuth) {
    return res.status(400).json({ error: 'TMDB API key not configured' });
  }

  try {
    const data = await tmdbFetch(`/movie/${movieId}`, tmdbAuth, {
      append_to_response: 'credits',
      language: 'en-US',
    });
    const crew = Array.isArray(data.credits?.crew) ? data.credits.crew : [];
    const directors = crew
      .filter((person) => person.job === 'Director' && person.name)
      .map((person) => person.name);

    return res.json({
      source: 'tmdb',
      tmdbId: Number(data.id) || movieId,
      title: String(data.title ?? data.original_title ?? '').trim(),
      releaseYear: data.release_date
        ? Number.parseInt(String(data.release_date).slice(0, 4), 10) || 0
        : 0,
      director: directors.slice(0, 2).join(', '),
      posterUrl: data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : '',
      backdropUrl: data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : '',
      runtimeMinutes: Number.isInteger(data.runtime) ? data.runtime : 0,
      genres: Array.isArray(data.genres)
        ? data.genres.map((g) => String(g.name ?? '')).filter(Boolean).slice(0, 6)
        : [],
      overview: String(data.overview ?? '').trim(),
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to fetch TMDB movie details',
    });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir, { maxAge: '1h', index: false }));

app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number.parseInt(process.env.PORT || '8080', 10);
const host = process.env.HOST || '0.0.0.0';

app.listen(port, host, () => {
  console.log(`Celluloid listening on http://${host}:${port} (SQLite: ${getDatabasePath()})`);
});
