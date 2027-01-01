import type { MovieLog, MovieLogDraft, WatchVenue } from '../types';

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractWatchedYear(watchedDate: string): number {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(watchedDate.trim());
  if (!match) return new Date().getFullYear();
  const year = Number.parseInt(match[1], 10);
  if (year < 1900 || year > 2100) return new Date().getFullYear();
  return year;
}

export function extractWatchedMonth(watchedDate: string): number {
  const match = /^[0-9]{4}-([0-9]{2})-[0-9]{2}$/.exec(watchedDate.trim());
  if (!match) return 0;
  const month = Number.parseInt(match[1], 10);
  return month >= 1 && month <= 12 ? month - 1 : 0;
}

export function formatShortDate(isoDate: string): string {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  return `${MONTH_SHORT[monthIdx] ?? match[2]} ${day}`;
}

export function formatLongDate(isoDate: string): string {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  return `${MONTH_LONG[monthIdx] ?? match[2]} ${day}, ${match[1]}`;
}

export function formatRuntime(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return '—';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatRatingNumber(rating: number): string {
  if (!rating || rating <= 0) return '—';
  return Number.isInteger(rating) ? `${rating}.0` : rating.toFixed(1);
}

export function sanitizeHttpsUrl(url: string): string {
  const trimmed = url.trim().slice(0, 1000);
  if (!trimmed) return '';
  return /^https:\/\/.+/.test(trimmed) ? trimmed : '';
}

export function clampHalfStarRating(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  const snapped = Math.round(val * 2) / 2;
  return Math.max(0, Math.min(5, snapped));
}

export function sanitizeVenue(raw: string | undefined | null): WatchVenue {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'theater' || val === 'theatre' || val === 'cinema' || val === 'movie theater') {
    return 'theater';
  }
  if (val === 'home' || val === 'at home') return 'home';
  return '';
}

export function sanitizePlaceId(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  return /^[A-Za-z0-9_-]{1,256}$/.test(trimmed) ? trimmed : '';
}

export function sanitizeTicketStubUrl(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim().slice(0, 200);
  if (!trimmed) return '';
  const match = /^\/api\/tickets\/([a-f0-9-]{36}\.(?:jpg|jpeg|png|webp))$/i.exec(trimmed);
  return match ? `/api/tickets/${match[1].toLowerCase()}` : '';
}

export async function processTicketStubFile(
  file: File,
  enhanceScan: boolean
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas unavailable.');
    }

    if (enhanceScan) {
      ctx.filter = 'contrast(1.18) brightness(1.04) saturate(0.92)';
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function sanitizeMovieDraft(draft: MovieLogDraft): MovieLogDraft {
  const rawWatched = draft.watchedDate.trim();
  const dateMatch = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(rawWatched);
  const parsedYear = dateMatch ? Number.parseInt(dateMatch[1], 10) : 0;
  const watchedDate =
    dateMatch && parsedYear >= 1900 && parsedYear <= 2100
      ? rawWatched
      : getTodayIso();
  const watchedYear = extractWatchedYear(watchedDate);
  const releaseYearRaw = Number.isFinite(draft.releaseYear)
    ? Math.trunc(draft.releaseYear)
    : 0;
  const releaseYear =
    releaseYearRaw >= 1888 && releaseYearRaw <= 2100 ? releaseYearRaw : 0;
  const runtimeRaw = Number.isFinite(draft.runtimeMinutes)
    ? Math.trunc(draft.runtimeMinutes)
    : 0;
  const runtimeMinutes = Math.max(0, Math.min(1500, runtimeRaw));
  const tmdbRaw = Number.isFinite(draft.tmdbId) ? Math.trunc(draft.tmdbId) : 0;
  const tmdbId = Math.max(0, Math.min(99999999, tmdbRaw));

  const genres = Array.from(
    new Set(
      (draft.genres || [])
        .map((g) => g.trim().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, 10);

  const tags = Array.from(
    new Set(
      (draft.tags || [])
        .map((t) => t.trim().toLowerCase().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, 15);

  const rawTheaterName = String(draft.theaterName ?? '').trim().slice(0, 200);
  const rawTheaterPlaceId = sanitizePlaceId(draft.theaterPlaceId);
  let venue = sanitizeVenue(draft.venue);
  if (!venue && (rawTheaterName || rawTheaterPlaceId)) {
    venue = 'theater';
  }
  const theaterName = venue === 'theater' ? rawTheaterName : '';
  const theaterPlaceId = venue === 'theater' ? rawTheaterPlaceId : '';

  return {
    title: draft.title.trim().slice(0, 200),
    releaseYear,
    watchedDate,
    watchedYear,
    rating: clampHalfStarRating(draft.rating),
    review: draft.review.trim().slice(0, 5000),
    director: draft.director.trim().slice(0, 150),
    posterUrl: sanitizeHttpsUrl(draft.posterUrl),
    backdropUrl: sanitizeHttpsUrl(draft.backdropUrl),
    runtimeMinutes,
    genres,
    tags,
    tmdbId,
    venue,
    theaterName,
    theaterPlaceId,
    ticketStubUrl: sanitizeTicketStubUrl(draft.ticketStubUrl),
    rewatch: Boolean(draft.rewatch),
    liked: Boolean(draft.liked),
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLogsToCsv(logs: MovieLog[]): string {
  const headers = [
    'Watched Date',
    'Watched Year',
    'Title',
    'Release Year',
    'Director',
    'Venue',
    'Theater',
    'Theater Place ID',
    'Rating',
    'Liked',
    'Rewatch',
    'Runtime (min)',
    'Genres',
    'Tags',
    'Review',
  ];
  const rows = logs.map((l) =>
    [
      l.watchedDate,
      l.watchedYear,
      l.title,
      l.releaseYear || '',
      l.director,
      l.venue === 'theater' ? 'Movie Theater' : l.venue === 'home' ? 'Home' : '',
      l.theaterName || '',
      l.theaterPlaceId || '',
      l.rating || '',
      l.liked ? 'Yes' : 'No',
      l.rewatch ? 'Yes' : 'No',
      l.runtimeMinutes || '',
      l.genres.join('; '),
      l.tags.join(', '),
      l.review,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

export function parseLetterboxdCsv(csvText: string): MovieLogDraft[] {
  const rows = parseCsvRows(csvText.replace(/^\uFEFF/, ''));
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));

  const titleIdx = idx(['name', 'title']);
  const yearIdx = idx(['year', 'release year']);
  const watchedIdx = idx(['watched date', 'date']);
  const ratingIdx = idx(['rating']);
  const rewatchIdx = idx(['rewatch']);
  const tagsIdx = idx(['tags']);
  const reviewIdx = idx(['review']);
  const directorIdx = idx(['director']);
  const likedIdx = idx(['liked']);
  const venueIdx = idx(['venue', 'location', 'where watched']);
  const theaterIdx = idx(['theater', 'cinema', 'movie theater']);
  const theaterPlaceIdIdx = idx(['theater place id', 'place id']);

  if (titleIdx === -1) return [];

  const drafts: MovieLogDraft[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (r[titleIdx] ?? '').trim();
    if (!title) continue;

    const rawDate = watchedIdx !== -1 ? (r[watchedIdx] ?? '').trim() : '';
    const watchedDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawDate)
      ? rawDate
      : getTodayIso();

    const releaseYear =
      yearIdx !== -1 ? Number.parseInt((r[yearIdx] ?? '').trim(), 10) || 0 : 0;
    const rating =
      ratingIdx !== -1 ? Number.parseFloat((r[ratingIdx] ?? '').trim()) || 0 : 0;
    const rewatchStr = rewatchIdx !== -1 ? (r[rewatchIdx] ?? '').trim().toLowerCase() : '';
    const likedStr = likedIdx !== -1 ? (r[likedIdx] ?? '').trim().toLowerCase() : '';
    const rawTags = tagsIdx !== -1 ? (r[tagsIdx] ?? '').trim() : '';
    const tags = rawTags
      ? rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
    const rawVenue = venueIdx !== -1 ? (r[venueIdx] ?? '').trim() : '';
    const rawTheaterName = theaterIdx !== -1 ? (r[theaterIdx] ?? '').trim() : '';
    const rawTheaterPlaceId =
      theaterPlaceIdIdx !== -1 ? (r[theaterPlaceIdIdx] ?? '').trim() : '';

    drafts.push(
      sanitizeMovieDraft({
        title,
        releaseYear,
        watchedDate,
        watchedYear: extractWatchedYear(watchedDate),
        rating,
        review: reviewIdx !== -1 ? (r[reviewIdx] ?? '').trim() : '',
        director: directorIdx !== -1 ? (r[directorIdx] ?? '').trim() : '',
        posterUrl: '',
        backdropUrl: '',
        runtimeMinutes: 0,
        genres: [],
        tags,
        tmdbId: 0,
        venue: sanitizeVenue(rawVenue),
        theaterName: rawTheaterName,
        theaterPlaceId: rawTheaterPlaceId,
        ticketStubUrl: '',
        rewatch: rewatchStr === 'yes' || rewatchStr === 'true' || rewatchStr === '1',
        liked: likedStr === 'yes' || likedStr === 'true' || likedStr === '1',
      })
    );
  }
  return drafts;
}
