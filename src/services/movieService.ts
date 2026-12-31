import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MovieLog, MovieLogDraft, SearchMovieResult, UserPreference } from '../types';
import { sanitizeMovieDraft } from '../utils/format';

const LOGS_COLLECTION = 'movie_logs';
const PREFS_COLLECTION = 'user_preferences';

export function subscribeMovieLogs(
  ownerId: string,
  onData: (logs: MovieLog[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, LOGS_COLLECTION), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MovieLog[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ownerId),
          title: String(d.title ?? ''),
          releaseYear: Number(d.releaseYear ?? 0),
          watchedDate: String(d.watchedDate ?? ''),
          watchedYear: Number(d.watchedYear ?? 0),
          rating: Number(d.rating ?? 0),
          review: String(d.review ?? ''),
          director: String(d.director ?? ''),
          posterUrl: String(d.posterUrl ?? ''),
          backdropUrl: String(d.backdropUrl ?? ''),
          runtimeMinutes: Number(d.runtimeMinutes ?? 0),
          genres: Array.isArray(d.genres) ? d.genres.map(String) : [],
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          tmdbId: Number(d.tmdbId ?? 0),
          rewatch: Boolean(d.rewatch),
          liked: Boolean(d.liked),
          createdAt: String(d.createdAt ?? ''),
          updatedAt: String(d.updatedAt ?? ''),
        };
      });
      items.sort((a, b) => {
        if (b.watchedDate !== a.watchedDate) {
          return b.watchedDate.localeCompare(a.watchedDate);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, LOGS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createMovieLog(ownerId: string, draft: MovieLogDraft): Promise<string> {
  const clean = sanitizeMovieDraft(draft);
  const now = new Date().toISOString();
  const payload = {
    ...clean,
    ownerId,
    createdAt: now,
    updatedAt: now,
  };
  try {
    const ref = await addDoc(collection(db, LOGS_COLLECTION), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, LOGS_COLLECTION);
  }
}

export async function updateMovieLog(
  logId: string,
  ownerId: string,
  createdAt: string,
  draft: MovieLogDraft
): Promise<void> {
  const clean = sanitizeMovieDraft(draft);
  const path = `${LOGS_COLLECTION}/${logId}`;
  const payload = {
    ...clean,
    ownerId,
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  try {
    await updateDoc(doc(db, LOGS_COLLECTION, logId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMovieLog(logId: string): Promise<void> {
  const path = `${LOGS_COLLECTION}/${logId}`;
  try {
    await deleteDoc(doc(db, LOGS_COLLECTION, logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeUserPreferences(
  ownerId: string,
  onData: (prefs: UserPreference) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, PREFS_COLLECTION, ownerId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          ownerId,
          annualGoal: 52,
          tmdbApiKey: '',
          updatedAt: '',
        });
        return;
      }
      const d = snap.data();
      onData({
        ownerId,
        annualGoal: Number(d.annualGoal ?? 52),
        tmdbApiKey: String(d.tmdbApiKey ?? ''),
        updatedAt: String(d.updatedAt ?? ''),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${PREFS_COLLECTION}/${ownerId}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveUserPreferences(
  ownerId: string,
  prefs: { annualGoal: number; tmdbApiKey: string }
): Promise<void> {
  const path = `${PREFS_COLLECTION}/${ownerId}`;
  const annualGoal = Math.max(0, Math.min(1000, Math.trunc(prefs.annualGoal || 0)));
  const tmdbApiKey = prefs.tmdbApiKey.trim().slice(0, 300);
  try {
    await setDoc(doc(db, PREFS_COLLECTION, ownerId), {
      ownerId,
      annualGoal,
      tmdbApiKey,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function searchMoviesCatalog(
  queryText: string,
  tmdbApiKey: string,
  signal?: AbortSignal
): Promise<{ source: string; results: SearchMovieResult[]; warning?: string }> {
  const headers: Record<string, string> = {};
  if (tmdbApiKey.trim()) {
    headers['x-tmdb-key'] = tmdbApiKey.trim();
  }
  const resp = await fetch(`/api/movies/search?q=${encodeURIComponent(queryText)}`, {
    headers,
    signal,
  });
  if (!resp.ok) {
    throw new Error('Could not search movie catalog right now.');
  }
  return resp.json();
}

export async function fetchTmdbDetails(
  tmdbId: number,
  tmdbApiKey: string
): Promise<SearchMovieResult | null> {
  if (!tmdbId || !tmdbApiKey.trim()) return null;
  const resp = await fetch(`/api/movies/tmdb/${tmdbId}`, {
    headers: { 'x-tmdb-key': tmdbApiKey.trim() },
  });
  if (!resp.ok) return null;
  return resp.json();
}
