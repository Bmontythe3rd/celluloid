import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_PATH = path.resolve(process.env.CELLULOID_DB_PATH || path.join(DEFAULT_DATA_DIR, 'celluloid.db'));
const TICKETS_DIR = path.join(path.dirname(DB_PATH), 'tickets');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(TICKETS_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS movie_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    release_year INTEGER NOT NULL DEFAULT 0,
    watched_date TEXT NOT NULL,
    watched_year INTEGER NOT NULL,
    rating REAL NOT NULL DEFAULT 0,
    review TEXT NOT NULL DEFAULT '',
    director TEXT NOT NULL DEFAULT '',
    poster_url TEXT NOT NULL DEFAULT '',
    backdrop_url TEXT NOT NULL DEFAULT '',
    runtime_minutes INTEGER NOT NULL DEFAULT 0,
    genres_json TEXT NOT NULL DEFAULT '[]',
    tags_json TEXT NOT NULL DEFAULT '[]',
    tmdb_id INTEGER NOT NULL DEFAULT 0,
    venue TEXT NOT NULL DEFAULT '',
    theater_name TEXT NOT NULL DEFAULT '',
    theater_place_id TEXT NOT NULL DEFAULT '',
    ticket_stub_url TEXT NOT NULL DEFAULT '',
    rewatch INTEGER NOT NULL DEFAULT 0,
    liked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_movie_logs_watched_year ON movie_logs(watched_year DESC, watched_date DESC);
  CREATE INDEX IF NOT EXISTS idx_movie_logs_watched_date ON movie_logs(watched_date DESC);

  CREATE TABLE IF NOT EXISTS ticket_files (
    filename TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mime_type TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_ticket_files_user ON ticket_files(user_id);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member',
    annual_goal INTEGER NOT NULL DEFAULT 52,
    password_hash TEXT NOT NULL,
    totp_secret TEXT NOT NULL DEFAULT '',
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    totp_pending_secret TEXT NOT NULL DEFAULT '',
    recovery_codes_json TEXT NOT NULL DEFAULT '[]',
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS passkeys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    key_type TEXT NOT NULL DEFAULT 'passkey',
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    device_type TEXT NOT NULL DEFAULT 'singleDevice',
    backed_up INTEGER NOT NULL DEFAULT 0,
    transports_json TEXT NOT NULL DEFAULT '[]',
    aaguid TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id);

  CREATE TABLE IF NOT EXISTS auth_challenges (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT '',
    challenge TEXT NOT NULL,
    meta_json TEXT NOT NULL DEFAULT '{}',
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_auth_challenges_expires ON auth_challenges(expires_at);

  CREATE TABLE IF NOT EXISTS app_login_requests (
    id TEXT PRIMARY KEY,
    poll_secret_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    user_id TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

// Non-destructive schema migrations for existing celluloid.db files
const existingColumns = db
  .prepare('PRAGMA table_info(movie_logs)')
  .all()
  .map((col) => col.name);
if (!existingColumns.includes('user_id')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN user_id TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('venue')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN venue TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('theater_name')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN theater_name TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('theater_place_id')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN theater_place_id TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('ticket_stub_url')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN ticket_stub_url TEXT NOT NULL DEFAULT '';");
}
db.exec(
  'CREATE INDEX IF NOT EXISTS idx_movie_logs_user_year ON movie_logs(user_id, watched_year DESC, watched_date DESC);'
);

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeStringArray(arr, maxItems, maxLen, lowercase = false) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    let val = String(item ?? '').trim().slice(0, maxLen);
    if (lowercase) val = val.toLowerCase();
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function sanitizeUrl(url) {
  const trimmed = String(url ?? '').trim().slice(0, 1000);
  if (!trimmed) return '';
  return /^https?:\/\/.+/.test(trimmed) ? trimmed : '';
}

function sanitizeVenue(raw) {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'theater' || val === 'theatre' || val === 'cinema') return 'theater';
  if (val === 'home') return 'home';
  return '';
}

const TICKET_STUB_URL_RE = /^\/api\/tickets\/([a-f0-9-]{36}\.(?:jpg|jpeg|png|webp))$/i;

function sanitizeTicketStubUrl(raw) {
  const trimmed = String(raw ?? '').trim().slice(0, 200);
  if (!trimmed) return '';
  const match = TICKET_STUB_URL_RE.exec(trimmed);
  return match ? `/api/tickets/${match[1].toLowerCase()}` : '';
}

function extractTicketFilename(ticketStubUrl) {
  const match = TICKET_STUB_URL_RE.exec(String(ticketStubUrl ?? '').trim());
  return match ? match[1].toLowerCase() : '';
}

function sanitizePlaceId(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  return /^[A-Za-z0-9_-]{1,256}$/.test(trimmed) ? trimmed : '';
}

export function sanitizeUsername(raw) {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(cleaned)) {
    throw new Error('Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.');
  }
  return cleaned;
}

function sanitizeRole(raw) {
  return String(raw ?? '').trim().toLowerCase() === 'admin' ? 'admin' : 'member';
}

function sanitizeLogInput(input) {
  const title = String(input?.title ?? '').trim().slice(0, 200);
  if (!title) {
    throw new Error('Title is required');
  }

  const rawDate = String(input?.watchedDate ?? '').trim();
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(rawDate);
  const parsedYear = match ? Number.parseInt(match[1], 10) : 0;
  const watchedDate =
    match && parsedYear >= 1900 && parsedYear <= 2100 ? rawDate : getTodayIso();
  const watchedYear = Number.parseInt(watchedDate.slice(0, 4), 10);

  const rawRelease = Number.parseInt(String(input?.releaseYear ?? 0), 10) || 0;
  const releaseYear = rawRelease >= 1888 && rawRelease <= 2100 ? rawRelease : 0;

  const rawRating = Number(input?.rating ?? 0);
  const rating =
    Number.isFinite(rawRating) && rawRating > 0
      ? Math.max(0, Math.min(5, Math.round(rawRating * 2) / 2))
      : 0;

  const rawRuntime = Number.parseInt(String(input?.runtimeMinutes ?? 0), 10) || 0;
  const runtimeMinutes = Math.max(0, Math.min(1500, rawRuntime));

  const rawTmdb = Number.parseInt(String(input?.tmdbId ?? 0), 10) || 0;
  const tmdbId = Math.max(0, Math.min(99999999, rawTmdb));

  const rawTheaterName = String(input?.theaterName ?? '').trim().slice(0, 200);
  const rawTheaterPlaceId = sanitizePlaceId(input?.theaterPlaceId);
  let venue = sanitizeVenue(input?.venue);
  if (!venue && (rawTheaterName || rawTheaterPlaceId)) {
    venue = 'theater';
  }
  const theaterName = venue === 'theater' ? rawTheaterName : '';
  const theaterPlaceId = venue === 'theater' ? rawTheaterPlaceId : '';
  const ticketStubUrl = sanitizeTicketStubUrl(input?.ticketStubUrl);

  return {
    title,
    releaseYear,
    watchedDate,
    watchedYear,
    rating,
    review: String(input?.review ?? '').trim().slice(0, 5000),
    director: String(input?.director ?? '').trim().slice(0, 150),
    posterUrl: sanitizeUrl(input?.posterUrl),
    backdropUrl: sanitizeUrl(input?.backdropUrl),
    runtimeMinutes,
    genres: sanitizeStringArray(input?.genres, 10, 40, false),
    tags: sanitizeStringArray(input?.tags, 15, 40, true),
    tmdbId,
    venue,
    theaterName,
    theaterPlaceId,
    ticketStubUrl,
    rewatch: Boolean(input?.rewatch),
    liked: Boolean(input?.liked),
  };
}

function rowToLog(row) {
  if (!row) return null;
  let genres = [];
  let tags = [];
  try {
    genres = JSON.parse(row.genres_json || '[]');
  } catch {
    genres = [];
  }
  try {
    tags = JSON.parse(row.tags_json || '[]');
  } catch {
    tags = [];
  }
  const venue = sanitizeVenue(row.venue);
  return {
    id: row.id,
    title: row.title,
    releaseYear: row.release_year,
    watchedDate: row.watched_date,
    watchedYear: row.watched_year,
    rating: row.rating,
    review: row.review,
    director: row.director,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    runtimeMinutes: row.runtime_minutes,
    genres: Array.isArray(genres) ? genres : [],
    tags: Array.isArray(tags) ? tags : [],
    tmdbId: row.tmdb_id,
    venue,
    theaterName: venue === 'theater' ? String(row.theater_name ?? '').trim() : '',
    theaterPlaceId: venue === 'theater' ? sanitizePlaceId(row.theater_place_id) : '',
    ticketStubUrl: sanitizeTicketStubUrl(row.ticket_stub_url),
    rewatch: Boolean(row.rewatch),
    liked: Boolean(row.liked),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseJsonArraySafe(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseJsonObjectSafe(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function rowToPasskey(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    keyType: row.key_type === 'security_key' ? 'security_key' : 'passkey',
    publicKey: row.public_key,
    counter: Number(row.counter) || 0,
    deviceType: row.device_type || 'singleDevice',
    backedUp: Boolean(row.backed_up),
    transports: parseJsonArraySafe(row.transports_json),
    aaguid: row.aaguid || '',
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at || '',
  };
}

export function toPublicPasskey(pk) {
  return {
    id: pk.id,
    name: pk.name,
    keyType: pk.keyType,
    deviceType: pk.deviceType,
    backedUp: pk.backedUp,
    transports: pk.transports,
    createdAt: pk.createdAt,
    lastUsedAt: pk.lastUsedAt,
  };
}

// Prepared statements — Movie Logs
const stmtListByUser = db.prepare(
  'SELECT * FROM movie_logs WHERE user_id = ? ORDER BY watched_date DESC, created_at DESC'
);
const stmtListByUserAndYear = db.prepare(
  'SELECT * FROM movie_logs WHERE user_id = ? AND watched_year = ? ORDER BY watched_date DESC, created_at DESC'
);
const stmtGetLogByIdAndUser = db.prepare('SELECT * FROM movie_logs WHERE id = ? AND user_id = ?');
const stmtInsertLog = db.prepare(`
  INSERT INTO movie_logs (
    id, user_id, title, release_year, watched_date, watched_year, rating, review,
    director, poster_url, backdrop_url, runtime_minutes, genres_json,
    tags_json, tmdb_id, venue, theater_name, theater_place_id, ticket_stub_url, rewatch, liked, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtUpdateLog = db.prepare(`
  UPDATE movie_logs SET
    title = ?, release_year = ?, watched_date = ?, watched_year = ?,
    rating = ?, review = ?, director = ?, poster_url = ?, backdrop_url = ?,
    runtime_minutes = ?, genres_json = ?, tags_json = ?, tmdb_id = ?,
    venue = ?, theater_name = ?, theater_place_id = ?, ticket_stub_url = ?, rewatch = ?, liked = ?, updated_at = ?
  WHERE id = ? AND user_id = ?
`);
const stmtDeleteLog = db.prepare('DELETE FROM movie_logs WHERE id = ? AND user_id = ?');
const stmtClaimOrphanLogs = db.prepare("UPDATE movie_logs SET user_id = ? WHERE user_id = ''");
const stmtDeleteLogsByUser = db.prepare('DELETE FROM movie_logs WHERE user_id = ?');
const stmtCountOrphanLogs = db.prepare("SELECT COUNT(*) AS count FROM movie_logs WHERE user_id = ''");
const stmtCountTicketUrlRefs = db.prepare(
  'SELECT COUNT(*) AS count FROM movie_logs WHERE user_id = ? AND ticket_stub_url = ?'
);

// Prepared statements — Ticket Stub Files
const stmtInsertTicketFile = db.prepare(`
  INSERT INTO ticket_files (filename, user_id, mime_type, created_at)
  VALUES (?, ?, ?, ?)
`);
const stmtGetTicketFileForUser = db.prepare(
  'SELECT filename, user_id, mime_type, created_at FROM ticket_files WHERE filename = ? AND user_id = ?'
);
const stmtDeleteTicketFileForUser = db.prepare(
  'DELETE FROM ticket_files WHERE filename = ? AND user_id = ?'
);

// Prepared statements — Settings
const stmtGetSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const stmtUpsertSetting = db.prepare(`
  INSERT INTO settings (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
`);

// Prepared statements — Users
const stmtCountUsers = db.prepare('SELECT COUNT(*) AS count FROM users');
const stmtCountActiveAdmins = db.prepare(
  "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND disabled = 0"
);
const stmtGetUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const stmtGetUserByUsername = db.prepare('SELECT * FROM users WHERE username = ?');
const stmtInsertUser = db.prepare(`
  INSERT INTO users (
    id, username, display_name, bio, role, annual_goal, password_hash,
    totp_secret, totp_enabled, totp_pending_secret, recovery_codes_json,
    disabled, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 0, '', '[]', 0, ?, ?)
`);
const stmtUpdateUserProfile = db.prepare(
  'UPDATE users SET display_name = ?, bio = ?, annual_goal = ?, updated_at = ? WHERE id = ?'
);
const stmtUpdateUserGoal = db.prepare(
  'UPDATE users SET annual_goal = ?, updated_at = ? WHERE id = ?'
);
const stmtUpdateUserPassword = db.prepare(
  'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?'
);
const stmtAdminUpdateUser = db.prepare(
  'UPDATE users SET display_name = ?, role = ?, disabled = ?, updated_at = ? WHERE id = ?'
);
const stmtDeleteUser = db.prepare('DELETE FROM users WHERE id = ?');
const stmtSetPendingTotp = db.prepare(
  'UPDATE users SET totp_pending_secret = ?, updated_at = ? WHERE id = ?'
);
const stmtEnableTotp = db.prepare(
  "UPDATE users SET totp_secret = ?, totp_enabled = 1, totp_pending_secret = '', recovery_codes_json = ?, updated_at = ? WHERE id = ?"
);
const stmtUpdateRecoveryCodes = db.prepare(
  'UPDATE users SET recovery_codes_json = ?, updated_at = ? WHERE id = ?'
);
const stmtDisableTotp = db.prepare(
  "UPDATE users SET totp_secret = '', totp_enabled = 0, totp_pending_secret = '', recovery_codes_json = '[]', updated_at = ? WHERE id = ?"
);
const stmtListUsersWithStats = db.prepare(`
  SELECT
    u.*,
    (SELECT COUNT(*) FROM movie_logs m WHERE m.user_id = u.id) AS log_count,
    (SELECT COUNT(*) FROM passkeys p WHERE p.user_id = u.id AND p.key_type = 'passkey') AS passkey_count,
    (SELECT COUNT(*) FROM passkeys p WHERE p.user_id = u.id AND p.key_type = 'security_key') AS security_key_count
  FROM users u
  ORDER BY u.created_at ASC
`);

// Prepared statements — Sessions
const stmtInsertSession = db.prepare(`
  INSERT INTO sessions (id, token_hash, user_id, user_agent, ip_address, created_at, last_seen_at, expires_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtGetSessionByTokenHash = db.prepare('SELECT * FROM sessions WHERE token_hash = ?');
const stmtTouchSession = db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?');
const stmtListSessionsByUser = db.prepare(
  'SELECT id, token_hash, user_agent, ip_address, created_at, last_seen_at, expires_at FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC'
);
const stmtDeleteSessionById = db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?');
const stmtDeleteSessionByTokenHash = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
const stmtDeleteSessionsForUser = db.prepare('DELETE FROM sessions WHERE user_id = ?');
const stmtDeleteOtherSessions = db.prepare(
  'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?'
);
const stmtPurgeExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

// Prepared statements — Passkeys / FIDO2 keys
const stmtListPasskeysByUser = db.prepare(
  'SELECT * FROM passkeys WHERE user_id = ? ORDER BY created_at DESC'
);
const stmtGetPasskeyById = db.prepare('SELECT * FROM passkeys WHERE id = ?');
const stmtCountPasskeysByUser = db.prepare(`
  SELECT
    SUM(CASE WHEN key_type = 'passkey' THEN 1 ELSE 0 END) AS passkey_count,
    SUM(CASE WHEN key_type = 'security_key' THEN 1 ELSE 0 END) AS security_key_count
  FROM passkeys
  WHERE user_id = ?
`);
const stmtInsertPasskey = db.prepare(`
  INSERT INTO passkeys (
    id, user_id, name, key_type, public_key, counter, device_type, backed_up,
    transports_json, aaguid, created_at, last_used_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')
`);
const stmtUpdatePasskeyUsage = db.prepare(
  'UPDATE passkeys SET counter = ?, backed_up = ?, last_used_at = ? WHERE id = ?'
);
const stmtRenamePasskey = db.prepare('UPDATE passkeys SET name = ? WHERE id = ? AND user_id = ?');
const stmtDeletePasskey = db.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?');

// Prepared statements — Auth Challenges
const stmtInsertChallenge = db.prepare(`
  INSERT INTO auth_challenges (id, kind, user_id, challenge, meta_json, expires_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const stmtGetChallenge = db.prepare('SELECT * FROM auth_challenges WHERE id = ?');
const stmtDeleteChallenge = db.prepare('DELETE FROM auth_challenges WHERE id = ?');
const stmtPurgeExpiredChallenges = db.prepare('DELETE FROM auth_challenges WHERE expires_at <= ?');

// Prepared statements — App Browser-Handoff Login
const stmtInsertAppLogin = db.prepare(`
  INSERT INTO app_login_requests (id, poll_secret_hash, status, user_id, expires_at, created_at)
  VALUES (?, ?, 'pending', '', ?, ?)
`);
const stmtGetAppLogin = db.prepare('SELECT * FROM app_login_requests WHERE id = ?');
const stmtApproveAppLogin = db.prepare(
  "UPDATE app_login_requests SET status = 'approved', user_id = ? WHERE id = ? AND status = 'pending'"
);
const stmtConsumeAppLogin = db.prepare(
  "UPDATE app_login_requests SET status = 'consumed' WHERE id = ? AND status = 'approved'"
);
const stmtPurgeExpiredAppLogins = db.prepare('DELETE FROM app_login_requests WHERE expires_at <= ?');

export function getDatabasePath() {
  return DB_PATH;
}

export function getUserCount() {
  return Number(stmtCountUsers.get()?.count ?? 0);
}

export function getOrphanLogCount() {
  return Number(stmtCountOrphanLogs.get()?.count ?? 0);
}

export function needsInitialSetup() {
  return getUserCount() === 0;
}

export function getAllowSelfRegistration() {
  return stmtGetSetting.get('allowSelfRegistration')?.value === 'true';
}

export function toPublicUser(row) {
  if (!row) return null;
  let passkeyCount = Number(row.passkey_count);
  let securityKeyCount = Number(row.security_key_count);
  if (!Number.isFinite(passkeyCount) || !Number.isFinite(securityKeyCount)) {
    const counts = stmtCountPasskeysByUser.get(row.id);
    passkeyCount = Number(counts?.passkey_count ?? 0);
    securityKeyCount = Number(counts?.security_key_count ?? 0);
  }
  const totpEnabled = Boolean(row.totp_enabled);
  const recoveryCodesCount = parseJsonArraySafe(row.recovery_codes_json).length;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio || '',
    role: row.role === 'admin' ? 'admin' : 'member',
    annualGoal: Number.isFinite(Number(row.annual_goal)) ? Number(row.annual_goal) : 52,
    totpEnabled,
    recoveryCodesRemaining: recoveryCodesCount,
    passkeyCount,
    securityKeyCount,
    has2fa: totpEnabled || passkeyCount + securityKeyCount > 0,
    disabled: Boolean(row.disabled),
    logCount: Number.isFinite(Number(row.log_count)) ? Number(row.log_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getUserById(id) {
  return stmtGetUserById.get(id) || null;
}

export function getUserByUsername(rawUsername) {
  const cleaned = String(rawUsername ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  return stmtGetUserByUsername.get(cleaned) || null;
}

export function createUser({
  username,
  displayName,
  bio = '',
  passwordHash,
  role = 'member',
  annualGoal = null,
  claimOrphanLogs = false,
}) {
  const cleanUsername = sanitizeUsername(username);
  const cleanDisplay = String(displayName ?? '').trim().slice(0, 80) || cleanUsername;
  const cleanBio = String(bio ?? '').trim().slice(0, 300);
  const cleanRole = sanitizeRole(role);

  let effectiveGoal = 52;
  if (annualGoal !== null && annualGoal !== undefined) {
    effectiveGoal = Math.max(0, Math.min(1000, Number.parseInt(String(annualGoal), 10) || 0));
  } else if (claimOrphanLogs) {
    const legacyGoal = Number.parseInt(String(stmtGetSetting.get('annualGoal')?.value ?? '52'), 10);
    if (Number.isFinite(legacyGoal)) {
      effectiveGoal = Math.max(0, Math.min(1000, legacyGoal));
    }
  }

  const existing = stmtGetUserByUsername.get(cleanUsername);
  if (existing) {
    throw new Error('That username is already taken.');
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  let claimedLogs = 0;

  db.exec('BEGIN');
  try {
    stmtInsertUser.run(
      id,
      cleanUsername,
      cleanDisplay,
      cleanBio,
      cleanRole,
      effectiveGoal,
      passwordHash,
      now,
      now
    );
    if (claimOrphanLogs) {
      const claimResult = stmtClaimOrphanLogs.run(id);
      claimedLogs = Number(claimResult.changes ?? 0);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    user: getUserById(id),
    claimedLogs,
  };
}

export function updateUserProfile(userId, { displayName, bio, annualGoal }) {
  const existing = getUserById(userId);
  if (!existing) return null;
  const cleanDisplay =
    displayName !== undefined
      ? String(displayName ?? '').trim().slice(0, 80) || existing.username
      : existing.display_name;
  const cleanBio = bio !== undefined ? String(bio ?? '').trim().slice(0, 300) : existing.bio;
  const cleanGoal =
    annualGoal !== undefined
      ? Math.max(0, Math.min(1000, Number.parseInt(String(annualGoal), 10) || 0))
      : existing.annual_goal;
  const now = new Date().toISOString();
  stmtUpdateUserProfile.run(cleanDisplay, cleanBio, cleanGoal, now, userId);
  return getUserById(userId);
}

export function updateUserPassword(userId, passwordHash) {
  const now = new Date().toISOString();
  stmtUpdateUserPassword.run(passwordHash, now, userId);
  return getUserById(userId);
}

export function listUsersWithStats() {
  return stmtListUsersWithStats.all().map(toPublicUser);
}

export function adminUpdateUser(targetUserId, { displayName, role, disabled, passwordHash }) {
  const target = getUserById(targetUserId);
  if (!target) {
    throw new Error('User not found.');
  }

  const nextRole = role !== undefined ? sanitizeRole(role) : target.role;
  const nextDisabled = disabled !== undefined ? Boolean(disabled) : Boolean(target.disabled);
  const nextDisplay =
    displayName !== undefined
      ? String(displayName ?? '').trim().slice(0, 80) || target.username
      : target.display_name;

  const wasActiveAdmin = target.role === 'admin' && !target.disabled;
  const willBeActiveAdmin = nextRole === 'admin' && !nextDisabled;
  if (wasActiveAdmin && !willBeActiveAdmin) {
    const activeAdmins = Number(stmtCountActiveAdmins.get()?.count ?? 0);
    if (activeAdmins <= 1) {
      throw new Error('Cannot remove or disable the last active administrator.');
    }
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    stmtAdminUpdateUser.run(nextDisplay, nextRole, nextDisabled ? 1 : 0, now, targetUserId);
    if (passwordHash) {
      stmtUpdateUserPassword.run(passwordHash, now, targetUserId);
    }
    if (nextDisabled) {
      stmtDeleteSessionsForUser.run(targetUserId);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return toPublicUser(getUserById(targetUserId));
}

export function adminDeleteUser(targetUserId, actingUserId) {
  if (targetUserId === actingUserId) {
    throw new Error('You cannot delete your own active admin account.');
  }
  const target = getUserById(targetUserId);
  if (!target) {
    throw new Error('User not found.');
  }
  if (target.role === 'admin' && !target.disabled) {
    const activeAdmins = Number(stmtCountActiveAdmins.get()?.count ?? 0);
    if (activeAdmins <= 1) {
      throw new Error('Cannot delete the last active administrator.');
    }
  }
  db.exec('BEGIN');
  try {
    stmtDeleteLogsByUser.run(targetUserId);
    stmtDeleteUser.run(targetUserId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return true;
}

// TOTP helpers
export function setPendingTotpSecret(userId, secretBase32) {
  stmtSetPendingTotp.run(secretBase32, new Date().toISOString(), userId);
}

export function enableTotp(userId, secretBase32, recoveryHashes) {
  stmtEnableTotp.run(secretBase32, JSON.stringify(recoveryHashes), new Date().toISOString(), userId);
  return getUserById(userId);
}

export function updateRecoveryCodes(userId, remainingHashes) {
  stmtUpdateRecoveryCodes.run(JSON.stringify(remainingHashes), new Date().toISOString(), userId);
}

export function disableTotp(userId) {
  stmtDisableTotp.run(new Date().toISOString(), userId);
  return getUserById(userId);
}

export function getUserRecoveryHashes(userRow) {
  return parseJsonArraySafe(userRow?.recovery_codes_json);
}

// Session helpers
export function createSession({ tokenHash, userId, userAgent = '', ipAddress = '', ttlSeconds }) {
  const id = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();
  const nowIso = now.toISOString();
  stmtInsertSession.run(
    id,
    tokenHash,
    userId,
    String(userAgent ?? '').slice(0, 240),
    String(ipAddress ?? '').slice(0, 80),
    nowIso,
    nowIso,
    expiresAt
  );
  return { id, expiresAt };
}

export function getSessionWithUser(tokenHash) {
  if (!tokenHash) return null;
  const session = stmtGetSessionByTokenHash.get(tokenHash);
  if (!session) return null;
  const nowIso = new Date().toISOString();
  if (session.expires_at <= nowIso) {
    stmtDeleteSessionByTokenHash.run(tokenHash);
    return null;
  }
  const user = getUserById(session.user_id);
  if (!user || user.disabled) {
    stmtDeleteSessionByTokenHash.run(tokenHash);
    return null;
  }
  stmtTouchSession.run(nowIso, session.id);
  return { session, user };
}

export function listUserSessions(userId, currentTokenHash) {
  const nowIso = new Date().toISOString();
  stmtPurgeExpiredSessions.run(nowIso);
  return stmtListSessionsByUser.all(userId).map((row) => ({
    id: row.id,
    userAgent: row.user_agent,
    ipAddress: row.ip_address,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    expiresAt: row.expires_at,
    current: row.token_hash === currentTokenHash,
  }));
}

export function deleteSessionById(sessionId, userId) {
  return stmtDeleteSessionById.run(sessionId, userId).changes > 0;
}

export function deleteSessionByTokenHash(tokenHash) {
  if (!tokenHash) return false;
  return stmtDeleteSessionByTokenHash.run(tokenHash).changes > 0;
}

export function deleteOtherUserSessions(userId, keepTokenHash) {
  return stmtDeleteOtherSessions.run(userId, keepTokenHash).changes;
}

// Passkey & FIDO2 Security Key helpers
export function listUserPasskeys(userId) {
  return stmtListPasskeysByUser.all(userId).map(rowToPasskey);
}

export function getPasskeyById(credentialId) {
  return rowToPasskey(stmtGetPasskeyById.get(credentialId));
}

export function createPasskey({
  id,
  userId,
  name,
  keyType = 'passkey',
  publicKey,
  counter = 0,
  deviceType = 'singleDevice',
  backedUp = false,
  transports = [],
  aaguid = '',
}) {
  const cleanName = String(name ?? '').trim().slice(0, 80) || (keyType === 'security_key' ? 'Security Key' : 'Passkey');
  const cleanType = keyType === 'security_key' ? 'security_key' : 'passkey';
  const now = new Date().toISOString();
  stmtInsertPasskey.run(
    id,
    userId,
    cleanName,
    cleanType,
    publicKey,
    Number(counter) || 0,
    String(deviceType || 'singleDevice'),
    backedUp ? 1 : 0,
    JSON.stringify(Array.isArray(transports) ? transports : []),
    String(aaguid || ''),
    now
  );
  return getPasskeyById(id);
}

export function updatePasskeyUsage(credentialId, newCounter, backedUp) {
  stmtUpdatePasskeyUsage.run(
    Number(newCounter) || 0,
    backedUp ? 1 : 0,
    new Date().toISOString(),
    credentialId
  );
}

export function renamePasskey(credentialId, userId, name) {
  const cleanName = String(name ?? '').trim().slice(0, 80);
  if (!cleanName) throw new Error('Key name cannot be empty.');
  return stmtRenamePasskey.run(cleanName, credentialId, userId).changes > 0;
}

export function deletePasskey(credentialId, userId) {
  return stmtDeletePasskey.run(credentialId, userId).changes > 0;
}

// Short-lived Auth Challenges (single-use)
export function createAuthChallenge({ kind, userId = '', challenge, meta = {}, ttlSeconds = 300 }) {
  const now = new Date();
  stmtPurgeExpiredChallenges.run(now.toISOString());
  const id = crypto.randomUUID();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();
  stmtInsertChallenge.run(id, kind, userId, challenge, JSON.stringify(meta), expiresAt);
  return { id, expiresAt };
}

export function getAuthChallenge(id) {
  const row = stmtGetChallenge.get(id);
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    stmtDeleteChallenge.run(id);
    return null;
  }
  return {
    id: row.id,
    kind: row.kind,
    userId: row.user_id,
    challenge: row.challenge,
    meta: parseJsonObjectSafe(row.meta_json),
    expiresAt: row.expires_at,
  };
}

export function consumeAuthChallenge(id) {
  const existing = getAuthChallenge(id);
  if (!existing) return null;
  stmtDeleteChallenge.run(id);
  return existing;
}

// Android Browser-Handoff Passkey / FIDO2 Login
export function createAppLoginRequest(pollSecretHash, ttlSeconds = 600) {
  const now = new Date();
  stmtPurgeExpiredAppLogins.run(now.toISOString());
  const id = crypto.randomBytes(16).toString('base64url');
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();
  stmtInsertAppLogin.run(id, pollSecretHash, expiresAt, now.toISOString());
  return { id, expiresAt };
}

export function getAppLoginRequest(id) {
  const row = stmtGetAppLogin.get(id);
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) return null;
  return row;
}

export function approveAppLoginRequest(id, userId) {
  const row = getAppLoginRequest(id);
  if (!row || row.status !== 'pending') return false;
  return stmtApproveAppLogin.run(userId, id).changes > 0;
}

export function consumeAppLoginRequest(id, pollSecretHash) {
  const row = getAppLoginRequest(id);
  if (!row) return { status: 'expired' };
  const expected = Buffer.from(String(row.poll_secret_hash), 'hex');
  const candidate = Buffer.from(String(pollSecretHash), 'hex');
  if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
    return { status: 'invalid' };
  }
  if (row.status === 'pending') {
    return { status: 'pending' };
  }
  if (row.status === 'approved' && row.user_id) {
    const changed = stmtConsumeAppLogin.run(id).changes;
    if (changed > 0) {
      return { status: 'approved', userId: row.user_id };
    }
  }
  return { status: 'expired' };
}

export function getTicketsDir() {
  return TICKETS_DIR;
}

export function saveTicketFile(userId, filename, mimeType) {
  const now = new Date().toISOString();
  stmtInsertTicketFile.run(filename, userId, mimeType, now);
}

export function getTicketFileForUser(filename, userId) {
  const row = stmtGetTicketFileForUser.get(filename, userId);
  if (!row) return null;
  return {
    filename: row.filename,
    userId: row.user_id,
    mimeType: row.mime_type,
    filePath: path.join(TICKETS_DIR, row.filename),
    createdAt: row.created_at,
  };
}

function resolveOwnedTicketStubUrl(userId, candidateUrl) {
  const cleanUrl = sanitizeTicketStubUrl(candidateUrl);
  if (!cleanUrl) return '';
  const filename = extractTicketFilename(cleanUrl);
  if (!filename) return '';
  const owned = stmtGetTicketFileForUser.get(filename, userId);
  return owned ? cleanUrl : '';
}

function cleanupUnusedTicketFile(userId, ticketStubUrl) {
  const cleanUrl = sanitizeTicketStubUrl(ticketStubUrl);
  if (!cleanUrl) return;
  const refs = Number(stmtCountTicketUrlRefs.get(userId, cleanUrl)?.count ?? 0);
  if (refs > 0) return;
  const filename = extractTicketFilename(cleanUrl);
  if (!filename) return;
  stmtDeleteTicketFileForUser.run(filename, userId);
  try {
    fs.unlinkSync(path.join(TICKETS_DIR, filename));
  } catch {
    // ignore missing file
  }
}

// Movie Logs CRUD (strictly scoped by userId)
export function listMovieLogs(userId, year = null) {
  const rows =
    Number.isInteger(year) && year >= 1900 && year <= 2100
      ? stmtListByUserAndYear.all(userId, year)
      : stmtListByUser.all(userId);
  return rows.map(rowToLog);
}

export function createMovieLog(userId, input) {
  const clean = sanitizeLogInput(input);
  const ownedTicketStubUrl = resolveOwnedTicketStubUrl(userId, clean.ticketStubUrl);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  stmtInsertLog.run(
    id,
    userId,
    clean.title,
    clean.releaseYear,
    clean.watchedDate,
    clean.watchedYear,
    clean.rating,
    clean.review,
    clean.director,
    clean.posterUrl,
    clean.backdropUrl,
    clean.runtimeMinutes,
    JSON.stringify(clean.genres),
    JSON.stringify(clean.tags),
    clean.tmdbId,
    clean.venue,
    clean.theaterName,
    clean.theaterPlaceId,
    ownedTicketStubUrl,
    clean.rewatch ? 1 : 0,
    clean.liked ? 1 : 0,
    now,
    now
  );
  return rowToLog(stmtGetLogByIdAndUser.get(id, userId));
}

export function importMovieLogs(userId, items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const created = [];
  db.exec('BEGIN');
  try {
    for (const item of items) {
      const clean = sanitizeLogInput(item);
      const ownedTicketStubUrl = resolveOwnedTicketStubUrl(userId, clean.ticketStubUrl);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      stmtInsertLog.run(
        id,
        userId,
        clean.title,
        clean.releaseYear,
        clean.watchedDate,
        clean.watchedYear,
        clean.rating,
        clean.review,
        clean.director,
        clean.posterUrl,
        clean.backdropUrl,
        clean.runtimeMinutes,
        JSON.stringify(clean.genres),
        JSON.stringify(clean.tags),
        clean.tmdbId,
        clean.venue,
        clean.theaterName,
        clean.theaterPlaceId,
        ownedTicketStubUrl,
        clean.rewatch ? 1 : 0,
        clean.liked ? 1 : 0,
        now,
        now
      );
      created.push(rowToLog(stmtGetLogByIdAndUser.get(id, userId)));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return created;
}

export function updateMovieLog(userId, id, input) {
  const existing = stmtGetLogByIdAndUser.get(id, userId);
  if (!existing) return null;
  const clean = sanitizeLogInput(input);
  const ownedTicketStubUrl = resolveOwnedTicketStubUrl(userId, clean.ticketStubUrl);
  const previousTicketUrl = sanitizeTicketStubUrl(existing.ticket_stub_url);
  const now = new Date().toISOString();
  stmtUpdateLog.run(
    clean.title,
    clean.releaseYear,
    clean.watchedDate,
    clean.watchedYear,
    clean.rating,
    clean.review,
    clean.director,
    clean.posterUrl,
    clean.backdropUrl,
    clean.runtimeMinutes,
    JSON.stringify(clean.genres),
    JSON.stringify(clean.tags),
    clean.tmdbId,
    clean.venue,
    clean.theaterName,
    clean.theaterPlaceId,
    ownedTicketStubUrl,
    clean.rewatch ? 1 : 0,
    clean.liked ? 1 : 0,
    now,
    id,
    userId
  );
  if (previousTicketUrl && previousTicketUrl !== ownedTicketStubUrl) {
    cleanupUnusedTicketFile(userId, previousTicketUrl);
  }
  return rowToLog(stmtGetLogByIdAndUser.get(id, userId));
}

export function deleteMovieLog(userId, id) {
  const existing = stmtGetLogByIdAndUser.get(id, userId);
  const previousTicketUrl = sanitizeTicketStubUrl(existing?.ticket_stub_url);
  const result = stmtDeleteLog.run(id, userId);
  if (result.changes > 0 && previousTicketUrl) {
    cleanupUnusedTicketFile(userId, previousTicketUrl);
  }
  return result.changes > 0;
}

export function normalizeFilmTitle(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function areSameFilm(a, b) {
  const tmdbA = Number(a.tmdbId) || 0;
  const tmdbB = Number(b.tmdbId) || 0;
  if (tmdbA > 0 && tmdbB > 0) {
    return tmdbA === tmdbB;
  }
  const titleA = normalizeFilmTitle(a.title);
  const titleB = normalizeFilmTitle(b.title);
  if (!titleA || titleA !== titleB) return false;
  const yearA = Number(a.releaseYear) || 0;
  const yearB = Number(b.releaseYear) || 0;
  return yearA === yearB || yearA === 0 || yearB === 0;
}

function scoreLogRichness(log) {
  let score = 0;
  if (log.ticketStubUrl) score += 60;
  if (log.review && log.review.trim().length > 0) {
    score += 35 + Math.min(15, Math.floor(log.review.trim().length / 40));
  }
  if (log.rating > 0) score += 25;
  if (log.theaterPlaceId) score += 18;
  else if (log.theaterName) score += 14;
  if (log.venue) score += 8;
  if (log.liked) score += 8;
  if (log.posterUrl) score += 10;
  if (log.backdropUrl) score += 5;
  if (log.tmdbId > 0) score += 8;
  if (log.director) score += 4;
  if (log.runtimeMinutes > 0) score += 3;
  if (Array.isArray(log.tags) && log.tags.length > 0) score += Math.min(6, log.tags.length * 2);
  return score;
}

export function importMovieLogsDetailed(userId, items, { skipDuplicates = false } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return { created: [], skipped: 0 };
  }
  const existingNonRewatches = skipDuplicates
    ? listMovieLogs(userId).filter((l) => !l.rewatch)
    : [];
  const seenNonRewatches = [...existingNonRewatches];
  const created = [];
  let skipped = 0;

  db.exec('BEGIN');
  try {
    for (const item of items) {
      const clean = sanitizeLogInput(item);
      if (skipDuplicates && !clean.rewatch) {
        const isDup = seenNonRewatches.some((other) => areSameFilm(other, clean));
        if (isDup) {
          skipped += 1;
          continue;
        }
      }
      const ownedTicketStubUrl = resolveOwnedTicketStubUrl(userId, clean.ticketStubUrl);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      stmtInsertLog.run(
        id,
        userId,
        clean.title,
        clean.releaseYear,
        clean.watchedDate,
        clean.watchedYear,
        clean.rating,
        clean.review,
        clean.director,
        clean.posterUrl,
        clean.backdropUrl,
        clean.runtimeMinutes,
        JSON.stringify(clean.genres),
        JSON.stringify(clean.tags),
        clean.tmdbId,
        clean.venue,
        clean.theaterName,
        clean.theaterPlaceId,
        ownedTicketStubUrl,
        clean.rewatch ? 1 : 0,
        clean.liked ? 1 : 0,
        now,
        now
      );
      const saved = rowToLog(stmtGetLogByIdAndUser.get(id, userId));
      created.push(saved);
      if (!saved.rewatch) {
        seenNonRewatches.push(saved);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { created, skipped };
}

export function updateMovieLogMetadata(userId, id, meta, { force = false } = {}) {
  const existingRow = stmtGetLogByIdAndUser.get(id, userId);
  if (!existingRow) return null;
  const existing = rowToLog(existingRow);

  const nextReleaseYear =
    (force || existing.releaseYear === 0) &&
    Number.isInteger(meta.releaseYear) &&
    meta.releaseYear >= 1888 &&
    meta.releaseYear <= 2100
      ? meta.releaseYear
      : existing.releaseYear;

  const cleanDirector = String(meta.director ?? '').trim().slice(0, 150);
  const nextDirector = (force || !existing.director) && cleanDirector ? cleanDirector : existing.director;

  const cleanPoster = sanitizeUrl(meta.posterUrl);
  const nextPoster = (force || !existing.posterUrl) && cleanPoster ? cleanPoster : existing.posterUrl;

  const cleanBackdrop = sanitizeUrl(meta.backdropUrl);
  const nextBackdrop =
    (force || !existing.backdropUrl) && cleanBackdrop ? cleanBackdrop : existing.backdropUrl;

  const cleanRuntime = Math.max(0, Math.min(1500, Number.parseInt(String(meta.runtimeMinutes ?? 0), 10) || 0));
  const nextRuntime =
    (force || existing.runtimeMinutes === 0) && cleanRuntime > 0
      ? cleanRuntime
      : existing.runtimeMinutes;

  const cleanGenres = sanitizeStringArray(meta.genres, 10, 40, false);
  const nextGenres =
    (force || existing.genres.length === 0) && cleanGenres.length > 0
      ? cleanGenres
      : existing.genres;

  const cleanTmdb = Math.max(0, Math.min(99999999, Number.parseInt(String(meta.tmdbId ?? 0), 10) || 0));
  const nextTmdb = (force || existing.tmdbId === 0) && cleanTmdb > 0 ? cleanTmdb : existing.tmdbId;

  const changed =
    nextReleaseYear !== existing.releaseYear ||
    nextDirector !== existing.director ||
    nextPoster !== existing.posterUrl ||
    nextBackdrop !== existing.backdropUrl ||
    nextRuntime !== existing.runtimeMinutes ||
    nextTmdb !== existing.tmdbId ||
    JSON.stringify(nextGenres) !== JSON.stringify(existing.genres);

  if (!changed) {
    return { log: existing, updated: false };
  }

  const now = new Date().toISOString();
  stmtUpdateLog.run(
    existing.title,
    nextReleaseYear,
    existing.watchedDate,
    existing.watchedYear,
    existing.rating,
    existing.review,
    nextDirector,
    nextPoster,
    nextBackdrop,
    nextRuntime,
    JSON.stringify(nextGenres),
    JSON.stringify(existing.tags),
    nextTmdb,
    existing.venue,
    existing.theaterName,
    existing.theaterPlaceId,
    existing.ticketStubUrl,
    existing.rewatch ? 1 : 0,
    existing.liked ? 1 : 0,
    now,
    id,
    userId
  );

  return { log: rowToLog(stmtGetLogByIdAndUser.get(id, userId)), updated: true };
}

export function findNonRewatchDuplicateGroups(userId) {
  const allLogs = listMovieLogs(userId);
  // Strictly exclude any entry marked as a rewatch
  const candidates = allLogs.filter((l) => !l.rewatch);
  const n = candidates.length;
  if (n < 2) {
    return { groupCount: 0, duplicateCount: 0, groups: [] };
  }

  // Union-Find so tmdbId matches and (normalizedTitle, releaseYear) matches cluster cleanly
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    let x = i;
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (areSameFilm(candidates[i], candidates[j])) {
        union(i, j);
      }
    }
  }

  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const arr = buckets.get(root) || [];
    arr.push(candidates[i]);
    buckets.set(root, arr);
  }

  const groups = [];
  let duplicateCount = 0;

  for (const items of buckets.values()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => {
      const diff = scoreLogRichness(b) - scoreLogRichness(a);
      if (diff !== 0) return diff;
      if (a.watchedDate !== b.watchedDate) {
        return a.watchedDate < b.watchedDate ? -1 : 1;
      }
      return a.createdAt < b.createdAt ? -1 : 1;
    });
    const [keep, ...duplicates] = sorted;
    duplicateCount += duplicates.length;
    groups.push({
      key: keep.tmdbId > 0 ? `tmdb:${keep.tmdbId}` : `${normalizeFilmTitle(keep.title)}|${keep.releaseYear || 0}`,
      title: keep.title,
      releaseYear: keep.releaseYear || duplicates.find((d) => d.releaseYear > 0)?.releaseYear || 0,
      keep,
      duplicates,
    });
  }

  groups.sort((a, b) => b.duplicates.length - a.duplicates.length || a.title.localeCompare(b.title));

  return {
    groupCount: groups.length,
    duplicateCount,
    groups,
  };
}

export function removeNonRewatchDuplicates(userId, { mergeMetadata = true } = {}) {
  const analysis = findNonRewatchDuplicateGroups(userId);
  if (analysis.duplicateCount === 0) {
    return { removed: 0, groupsCleaned: 0, logs: listMovieLogs(userId) };
  }

  const ticketsToCheck = [];
  let removed = 0;

  db.exec('BEGIN');
  try {
    for (const group of analysis.groups) {
      const keep = group.keep;
      const duplicates = group.duplicates;

      if (mergeMetadata) {
        const mergedReview =
          keep.review || duplicates.map((d) => d.review).find((r) => r && r.trim().length > 0) || '';
        const mergedRating =
          keep.rating > 0 ? keep.rating : duplicates.find((d) => d.rating > 0)?.rating || 0;
        const mergedLiked = keep.liked || duplicates.some((d) => d.liked);
        const mergedDirector = keep.director || duplicates.find((d) => d.director)?.director || '';
        const mergedPoster = keep.posterUrl || duplicates.find((d) => d.posterUrl)?.posterUrl || '';
        const mergedBackdrop =
          keep.backdropUrl || duplicates.find((d) => d.backdropUrl)?.backdropUrl || '';
        const mergedRuntime =
          keep.runtimeMinutes > 0
            ? keep.runtimeMinutes
            : duplicates.find((d) => d.runtimeMinutes > 0)?.runtimeMinutes || 0;
        const mergedReleaseYear =
          keep.releaseYear > 0
            ? keep.releaseYear
            : duplicates.find((d) => d.releaseYear > 0)?.releaseYear || 0;
        const mergedTmdbId =
          keep.tmdbId > 0 ? keep.tmdbId : duplicates.find((d) => d.tmdbId > 0)?.tmdbId || 0;
        const mergedGenres = sanitizeStringArray(
          [...keep.genres, ...duplicates.flatMap((d) => d.genres)],
          10,
          40,
          false
        );
        const mergedTags = sanitizeStringArray(
          [...keep.tags, ...duplicates.flatMap((d) => d.tags)],
          15,
          40,
          true
        );

        let mergedVenue = keep.venue;
        let mergedTheaterName = keep.theaterName;
        let mergedTheaterPlaceId = keep.theaterPlaceId;
        if (!mergedVenue) {
          const withTheater = duplicates.find((d) => d.venue === 'theater');
          const withAnyVenue = withTheater || duplicates.find((d) => d.venue);
          if (withAnyVenue) {
            mergedVenue = withAnyVenue.venue;
            mergedTheaterName = withAnyVenue.theaterName;
            mergedTheaterPlaceId = withAnyVenue.theaterPlaceId;
          }
        } else if (mergedVenue === 'theater' && !mergedTheaterPlaceId) {
          const withPlace = duplicates.find((d) => d.venue === 'theater' && d.theaterPlaceId);
          if (withPlace) {
            mergedTheaterName = mergedTheaterName || withPlace.theaterName;
            mergedTheaterPlaceId = withPlace.theaterPlaceId;
          } else if (!mergedTheaterName) {
            mergedTheaterName =
              duplicates.find((d) => d.venue === 'theater' && d.theaterName)?.theaterName || '';
          }
        }

        const mergedTicketStubUrl =
          keep.ticketStubUrl || duplicates.find((d) => d.ticketStubUrl)?.ticketStubUrl || '';

        const now = new Date().toISOString();
        stmtUpdateLog.run(
          keep.title,
          mergedReleaseYear,
          keep.watchedDate,
          keep.watchedYear,
          mergedRating,
          mergedReview,
          mergedDirector,
          mergedPoster,
          mergedBackdrop,
          mergedRuntime,
          JSON.stringify(mergedGenres),
          JSON.stringify(mergedTags),
          mergedTmdbId,
          mergedVenue,
          mergedTheaterName,
          mergedTheaterPlaceId,
          mergedTicketStubUrl,
          keep.rewatch ? 1 : 0,
          mergedLiked ? 1 : 0,
          now,
          keep.id,
          userId
        );
      }

      for (const dup of duplicates) {
        if (dup.ticketStubUrl) {
          ticketsToCheck.push(dup.ticketStubUrl);
        }
        const res = stmtDeleteLog.run(dup.id, userId);
        if (res.changes > 0) removed += 1;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  for (const ticketUrl of ticketsToCheck) {
    cleanupUnusedTicketFile(userId, ticketUrl);
  }

  return {
    removed,
    groupsCleaned: analysis.groupCount,
    logs: listMovieLogs(userId),
  };
}

// Per-user + server-wide settings
export function getUserSettings(userRow) {
  const isAdmin = userRow?.role === 'admin';
  const tmdbRow = stmtGetSetting.get('tmdbApiKey');
  const mapsRow = stmtGetSetting.get('googleMapsApiKey');
  const savedTmdbKey = tmdbRow ? String(tmdbRow.value) : '';
  const hasServerTmdbKey = Boolean(process.env.TMDB_API_KEY?.trim());
  const hasSavedGoogleMapsKey = Boolean(mapsRow?.value?.trim());
  const hasServerGoogleMapsKey = Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
  return {
    annualGoal: Number.isFinite(Number(userRow?.annual_goal))
      ? Math.max(0, Math.min(1000, Number(userRow.annual_goal)))
      : 52,
    tmdbApiKey: isAdmin ? savedTmdbKey : '',
    hasTmdbConfigured: Boolean(savedTmdbKey.trim() || hasServerTmdbKey),
    hasServerTmdbKey,
    hasGoogleMapsKey: hasSavedGoogleMapsKey || hasServerGoogleMapsKey,
    hasSavedGoogleMapsKey,
    hasServerGoogleMapsKey,
    allowSelfRegistration: getAllowSelfRegistration(),
  };
}

export function saveUserSettings(
  userRow,
  { annualGoal, tmdbApiKey, googleMapsApiKey, clearGoogleMapsApiKey, allowSelfRegistration }
) {
  const now = new Date().toISOString();
  const isAdmin = userRow?.role === 'admin';
  if (annualGoal !== undefined) {
    const clampedGoal = Math.max(
      0,
      Math.min(1000, Number.parseInt(String(annualGoal ?? 52), 10) || 0)
    );
    stmtUpdateUserGoal.run(clampedGoal, now, userRow.id);
  }

  if (isAdmin) {
    if (tmdbApiKey !== undefined) {
      const cleanKey = String(tmdbApiKey ?? '').trim().slice(0, 300);
      stmtUpsertSetting.run('tmdbApiKey', cleanKey, now);
    }
    if (clearGoogleMapsApiKey === true) {
      stmtUpsertSetting.run('googleMapsApiKey', '', now);
    } else if (typeof googleMapsApiKey === 'string' && googleMapsApiKey.trim().length > 0) {
      stmtUpsertSetting.run('googleMapsApiKey', googleMapsApiKey.trim().slice(0, 300), now);
    }
    if (typeof allowSelfRegistration === 'boolean') {
      stmtUpsertSetting.run('allowSelfRegistration', allowSelfRegistration ? 'true' : 'false', now);
    }
  }

  return getUserSettings(getUserById(userRow.id));
}

export function getEffectiveTmdbKey(headerKey = '') {
  const fromHeader = String(headerKey ?? '').trim();
  if (fromHeader) return fromHeader;
  const fromDb = stmtGetSetting.get('tmdbApiKey')?.value?.trim();
  if (fromDb) return fromDb;
  return (process.env.TMDB_API_KEY || '').trim();
}

export function getEffectiveGoogleMapsKey() {
  const fromDb = stmtGetSetting.get('googleMapsApiKey')?.value?.trim();
  if (fromDb) return fromDb;
  return (process.env.GOOGLE_MAPS_API_KEY || '').trim();
}
