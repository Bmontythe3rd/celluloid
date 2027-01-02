import type {
  DuplicateScanResult,
  EnrichLogsResult,
  MovieLog,
  MovieLogDraft,
  RemoveDuplicatesResult,
  SearchMovieResult,
  TheaterDetails,
  TheaterSuggestion,
  UserSettings,
} from '../types';
import { sanitizeMovieDraft } from '../utils/format';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function fetchMovieLogs(): Promise<MovieLog[]> {
  const data = await apiJson<{ logs: MovieLog[] }>('/api/logs');
  return data.logs;
}

export async function createMovieLog(draft: MovieLogDraft): Promise<MovieLog> {
  const clean = sanitizeMovieDraft(draft);
  const data = await apiJson<{ log: MovieLog }>('/api/logs', {
    method: 'POST',
    body: JSON.stringify(clean),
  });
  return data.log;
}

export async function updateMovieLog(logId: string, draft: MovieLogDraft): Promise<MovieLog> {
  const clean = sanitizeMovieDraft(draft);
  const data = await apiJson<{ log: MovieLog }>(`/api/logs/${encodeURIComponent(logId)}`, {
    method: 'PUT',
    body: JSON.stringify(clean),
  });
  return data.log;
}

export async function deleteMovieLog(logId: string): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/logs/${encodeURIComponent(logId)}`, {
    method: 'DELETE',
  });
}

export async function importMovieLogsBatch(
  drafts: MovieLogDraft[],
  skipDuplicates = false
): Promise<{ imported: number; skipped: number }> {
  const clean = drafts.map(sanitizeMovieDraft);
  const data = await apiJson<{ imported: number; skipped?: number }>('/api/logs/import', {
    method: 'POST',
    body: JSON.stringify({ logs: clean, skipDuplicates }),
  });
  return { imported: data.imported, skipped: data.skipped ?? 0 };
}

export async function enrichMovieLogs(forceAll = false): Promise<EnrichLogsResult> {
  return apiJson<EnrichLogsResult>('/api/logs/enrich', {
    method: 'POST',
    body: JSON.stringify({ forceAll }),
  });
}

export async function scanDuplicateLogs(): Promise<DuplicateScanResult> {
  return apiJson<DuplicateScanResult>('/api/logs/duplicates');
}

export async function removeDuplicateLogs(mergeMetadata = true): Promise<RemoveDuplicatesResult> {
  return apiJson<RemoveDuplicatesResult>('/api/logs/duplicates/remove', {
    method: 'POST',
    body: JSON.stringify({ mergeMetadata }),
  });
}

export async function fetchSettings(): Promise<UserSettings> {
  return apiJson<UserSettings>('/api/settings');
}

export async function saveSettings(next: {
  annualGoal?: number;
  tmdbApiKey?: string;
  googleMapsApiKey?: string;
  clearGoogleMapsApiKey?: boolean;
  allowSelfRegistration?: boolean;
}): Promise<UserSettings> {
  return apiJson<UserSettings>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(next),
  });
}

export async function searchMoviesCatalog(
  queryText: string,
  signal?: AbortSignal
): Promise<{ source: string; results: SearchMovieResult[]; warning?: string }> {
  const resp = await fetch(`/api/movies/search?q=${encodeURIComponent(queryText)}`, {
    credentials: 'same-origin',
    signal,
  });
  if (!resp.ok) {
    throw new Error('Could not search movie catalog right now.');
  }
  return resp.json();
}

export async function fetchTmdbDetails(tmdbId: number): Promise<SearchMovieResult | null> {
  if (!tmdbId) return null;
  const resp = await fetch(`/api/movies/tmdb/${tmdbId}`, { credentials: 'same-origin' });
  if (!resp.ok) return null;
  return resp.json();
}

export async function autocompleteTheaters(
  input: string,
  sessionToken?: string,
  signal?: AbortSignal
): Promise<TheaterSuggestion[]> {
  const data = await apiJson<{ suggestions: TheaterSuggestion[] }>('/api/theaters/autocomplete', {
    method: 'POST',
    body: JSON.stringify({ input, sessionToken }),
    signal,
  });
  return Array.isArray(data.suggestions) ? data.suggestions : [];
}

export async function fetchTheaterDetails(
  placeId: string,
  sessionToken?: string,
  signal?: AbortSignal
): Promise<TheaterDetails> {
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
  return apiJson<TheaterDetails>(`/api/theaters/${encodeURIComponent(placeId)}${qs}`, { signal });
}

export async function uploadTicketStub(imageData: string): Promise<string> {
  const data = await apiJson<{ ticketStubUrl: string }>('/api/tickets/upload', {
    method: 'POST',
    body: JSON.stringify({ imageData }),
  });
  return data.ticketStubUrl;
}
