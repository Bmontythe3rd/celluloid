import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMovieLog,
  deleteMovieLog,
  getDatabasePath,
  getEffectiveGoogleMapsKey,
  getEffectiveTmdbKey,
  getSettings,
  importMovieLogs,
  listMovieLogs,
  saveSettings,
  updateMovieLog,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(__dirname, '.env'));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

const GOOGLE_PLACES_BASE = 'https://places.googleapis.com/v1';
const GOOGLE_MAPS_SOLUTION_ID = 'gmp_git_agentskills_v1';
const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,256}$/;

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

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'celluloid', storage: 'sqlite' });
});

// Watch logs CRUD
app.get('/api/logs', (req, res) => {
  const yearParam = req.query.year ? Number.parseInt(String(req.query.year), 10) : null;
  const logs = listMovieLogs(Number.isInteger(yearParam) ? yearParam : null);
  res.json({ logs });
});

app.post('/api/logs', (req, res) => {
  try {
    const log = createMovieLog(req.body);
    res.status(201).json({ log });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid movie log' });
  }
});

app.post('/api/logs/import', (req, res) => {
  const items = Array.isArray(req.body?.logs) ? req.body.logs : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'No movie entries provided for import' });
  }
  try {
    const created = importMovieLogs(items);
    res.status(201).json({ imported: created.length, logs: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed' });
  }
});

app.put('/api/logs/:id', (req, res) => {
  try {
    const updated = updateMovieLog(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Watch entry not found' });
    }
    res.json({ log: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update entry' });
  }
});

app.delete('/api/logs/:id', (req, res) => {
  const deleted = deleteMovieLog(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Watch entry not found' });
  }
  res.json({ deleted: true });
});

// Personal settings (annual goal, optional TMDB key, optional server-side Google Maps key)
app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.put('/api/settings', (req, res) => {
  const updated = saveSettings({
    annualGoal: req.body?.annualGoal,
    tmdbApiKey: req.body?.tmdbApiKey,
    googleMapsApiKey: req.body?.googleMapsApiKey,
    clearGoogleMapsApiKey: Boolean(req.body?.clearGoogleMapsApiKey),
  });
  res.json(updated);
});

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
  return raw ? `Google Maps Places API (${resp.status}): ${raw.slice(0, 240)}` : `Google Maps Places API returned HTTP ${resp.status}`;
}

// Movie theater autocomplete via Google Maps Places API (New)
app.post('/api/theaters/autocomplete', async (req, res) => {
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
      error: 'Google Maps API key is not configured. Add a server-side key in Settings or set GOOGLE_MAPS_API_KEY.',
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

// Live movie theater details via Google Maps Places API (New) — never cached in SQLite
app.get('/api/theaters/:placeId', async (req, res) => {
  const placeId = String(req.params.placeId ?? '').trim();
  if (!PLACE_ID_RE.test(placeId)) {
    return res.status(400).json({ error: 'Invalid Google Place ID' });
  }

  const apiKey = getEffectiveGoogleMapsKey();
  if (!apiKey) {
    return res.status(400).json({
      error: 'Google Maps API key is not configured. Add a server-side key in Settings or set GOOGLE_MAPS_API_KEY.',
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

// Movie catalog search (TMDB if configured, otherwise built-in keyless catalog)
app.get('/api/movies/search', async (req, res) => {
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

app.get('/api/movies/tmdb/:id', async (req, res) => {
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
