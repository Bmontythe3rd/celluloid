import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_PATH = path.resolve(process.env.CELLULOID_DB_PATH || path.join(DEFAULT_DATA_DIR, 'celluloid.db'));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS movie_logs (
    id TEXT PRIMARY KEY,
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
    rewatch INTEGER NOT NULL DEFAULT 0,
    liked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_movie_logs_watched_year ON movie_logs(watched_year DESC, watched_date DESC);
  CREATE INDEX IF NOT EXISTS idx_movie_logs_watched_date ON movie_logs(watched_date DESC);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

// Non-destructive schema migration for existing celluloid.db files
const existingColumns = db
  .prepare('PRAGMA table_info(movie_logs)')
  .all()
  .map((col) => col.name);
if (!existingColumns.includes('venue')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN venue TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('theater_name')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN theater_name TEXT NOT NULL DEFAULT '';");
}
if (!existingColumns.includes('theater_place_id')) {
  db.exec("ALTER TABLE movie_logs ADD COLUMN theater_place_id TEXT NOT NULL DEFAULT '';");
}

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

function sanitizePlaceId(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  return /^[A-Za-z0-9_-]{1,256}$/.test(trimmed) ? trimmed : '';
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
    rewatch: Boolean(row.rewatch),
    liked: Boolean(row.liked),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const stmtListAll = db.prepare(
  'SELECT * FROM movie_logs ORDER BY watched_date DESC, created_at DESC'
);
const stmtListByYear = db.prepare(
  'SELECT * FROM movie_logs WHERE watched_year = ? ORDER BY watched_date DESC, created_at DESC'
);
const stmtGetById = db.prepare('SELECT * FROM movie_logs WHERE id = ?');
const stmtInsert = db.prepare(`
  INSERT INTO movie_logs (
    id, title, release_year, watched_date, watched_year, rating, review,
    director, poster_url, backdrop_url, runtime_minutes, genres_json,
    tags_json, tmdb_id, venue, theater_name, theater_place_id, rewatch, liked, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtUpdate = db.prepare(`
  UPDATE movie_logs SET
    title = ?, release_year = ?, watched_date = ?, watched_year = ?,
    rating = ?, review = ?, director = ?, poster_url = ?, backdrop_url = ?,
    runtime_minutes = ?, genres_json = ?, tags_json = ?, tmdb_id = ?,
    venue = ?, theater_name = ?, theater_place_id = ?, rewatch = ?, liked = ?, updated_at = ?
  WHERE id = ?
`);
const stmtDelete = db.prepare('DELETE FROM movie_logs WHERE id = ?');
const stmtGetSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const stmtUpsertSetting = db.prepare(`
  INSERT INTO settings (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
`);

export function getDatabasePath() {
  return DB_PATH;
}

export function listMovieLogs(year = null) {
  const rows =
    Number.isInteger(year) && year >= 1900 && year <= 2100
      ? stmtListByYear.all(year)
      : stmtListAll.all();
  return rows.map(rowToLog);
}

export function createMovieLog(input) {
  const clean = sanitizeLogInput(input);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  stmtInsert.run(
    id,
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
    clean.rewatch ? 1 : 0,
    clean.liked ? 1 : 0,
    now,
    now
  );
  return rowToLog(stmtGetById.get(id));
}

export function importMovieLogs(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const created = [];
  db.exec('BEGIN');
  try {
    for (const item of items) {
      const clean = sanitizeLogInput(item);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      stmtInsert.run(
        id,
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
        clean.rewatch ? 1 : 0,
        clean.liked ? 1 : 0,
        now,
        now
      );
      created.push(rowToLog(stmtGetById.get(id)));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return created;
}

export function updateMovieLog(id, input) {
  const existing = stmtGetById.get(id);
  if (!existing) return null;
  const clean = sanitizeLogInput(input);
  const now = new Date().toISOString();
  stmtUpdate.run(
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
    clean.rewatch ? 1 : 0,
    clean.liked ? 1 : 0,
    now,
    id
  );
  return rowToLog(stmtGetById.get(id));
}

export function deleteMovieLog(id) {
  const result = stmtDelete.run(id);
  return result.changes > 0;
}

export function getSettings() {
  const goalRow = stmtGetSetting.get('annualGoal');
  const tmdbRow = stmtGetSetting.get('tmdbApiKey');
  const mapsRow = stmtGetSetting.get('googleMapsApiKey');
  const annualGoal = goalRow ? Number.parseInt(goalRow.value, 10) : 52;
  const savedTmdbKey = tmdbRow ? String(tmdbRow.value) : '';
  const hasSavedGoogleMapsKey = Boolean(mapsRow?.value?.trim());
  const hasServerGoogleMapsKey = Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
  return {
    annualGoal: Number.isFinite(annualGoal) ? Math.max(0, Math.min(1000, annualGoal)) : 52,
    tmdbApiKey: savedTmdbKey,
    hasServerTmdbKey: Boolean(process.env.TMDB_API_KEY?.trim()),
    hasGoogleMapsKey: hasSavedGoogleMapsKey || hasServerGoogleMapsKey,
    hasSavedGoogleMapsKey,
    hasServerGoogleMapsKey,
  };
}

export function saveSettings({
  annualGoal,
  tmdbApiKey,
  googleMapsApiKey,
  clearGoogleMapsApiKey,
}) {
  const now = new Date().toISOString();
  const clampedGoal = Math.max(0, Math.min(1000, Number.parseInt(String(annualGoal ?? 52), 10) || 0));
  const cleanKey = String(tmdbApiKey ?? '').trim().slice(0, 300);
  stmtUpsertSetting.run('annualGoal', String(clampedGoal), now);
  stmtUpsertSetting.run('tmdbApiKey', cleanKey, now);

  if (clearGoogleMapsApiKey === true) {
    stmtUpsertSetting.run('googleMapsApiKey', '', now);
  } else if (typeof googleMapsApiKey === 'string' && googleMapsApiKey.trim().length > 0) {
    stmtUpsertSetting.run('googleMapsApiKey', googleMapsApiKey.trim().slice(0, 300), now);
  }

  return getSettings();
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
