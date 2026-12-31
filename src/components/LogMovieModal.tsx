import { useEffect, useRef, useState } from 'react';
import { Film, Heart, Loader2, PenLine, RotateCcw, Search, X } from 'lucide-react';
import type { MovieLog, MovieLogDraft, SearchMovieResult } from '../types';
import { fetchTmdbDetails, searchMoviesCatalog } from '../services/movieService';
import { extractWatchedYear, getTodayIso } from '../utils/format';
import { StarRatingInput } from './StarRating';

interface LogMovieModalProps {
  existingLog?: MovieLog | null;
  tmdbApiKey: string;
  isSignedIn: boolean;
  onClose: () => void;
  onSave: (draft: MovieLogDraft) => Promise<void>;
}

const EMPTY_DRAFT = (): MovieLogDraft => {
  const today = getTodayIso();
  return {
    title: '',
    releaseYear: 0,
    watchedDate: today,
    watchedYear: extractWatchedYear(today),
    rating: 0,
    review: '',
    director: '',
    posterUrl: '',
    backdropUrl: '',
    runtimeMinutes: 0,
    genres: [],
    tags: [],
    tmdbId: 0,
    rewatch: false,
    liked: false,
  };
};

export function LogMovieModal({
  existingLog,
  tmdbApiKey,
  isSignedIn,
  onClose,
  onSave,
}: LogMovieModalProps) {
  const isEditing = Boolean(existingLog);
  const [step, setStep] = useState<'search' | 'details'>(isEditing ? 'details' : 'search');
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchWarning, setSearchWarning] = useState('');
  const [searchResults, setSearchResults] = useState<SearchMovieResult[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [draft, setDraft] = useState<MovieLogDraft>(() =>
    existingLog
      ? {
          title: existingLog.title,
          releaseYear: existingLog.releaseYear,
          watchedDate: existingLog.watchedDate,
          watchedYear: existingLog.watchedYear,
          rating: existingLog.rating,
          review: existingLog.review,
          director: existingLog.director,
          posterUrl: existingLog.posterUrl,
          backdropUrl: existingLog.backdropUrl,
          runtimeMinutes: existingLog.runtimeMinutes,
          genres: existingLog.genres,
          tags: existingLog.tags,
          tmdbId: existingLog.tmdbId,
          rewatch: existingLog.rewatch,
          liked: existingLog.liked,
        }
      : EMPTY_DRAFT()
  );

  const [tagsInput, setTagsInput] = useState(() =>
    existingLog ? existingLog.tags.join(', ') : ''
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (step === 'search') {
      searchInputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (step !== 'search') return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchWarning('');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchWarning('');
      try {
        const res = await searchMoviesCatalog(trimmed, tmdbApiKey, controller.signal);
        setSearchResults(res.results);
        if (res.warning) setSearchWarning(res.warning);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchWarning('Could not reach movie catalog. You can still enter the film manually.');
        }
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [queryText, step, tmdbApiKey]);

  async function handleSelectSearchResult(item: SearchMovieResult) {
    let enriched = item;
    if (item.source === 'tmdb' && item.tmdbId > 0 && tmdbApiKey.trim()) {
      setLoadingDetail(true);
      try {
        const detail = await fetchTmdbDetails(item.tmdbId, tmdbApiKey);
        if (detail) enriched = detail;
      } finally {
        setLoadingDetail(false);
      }
    }

    setDraft((prev) => ({
      ...prev,
      title: enriched.title,
      releaseYear: enriched.releaseYear,
      director: enriched.director,
      posterUrl: enriched.posterUrl,
      backdropUrl: enriched.backdropUrl,
      runtimeMinutes: enriched.runtimeMinutes,
      genres: enriched.genres,
      tmdbId: enriched.tmdbId,
    }));
    setStep('details');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!draft.title.trim()) {
      setErrorMsg('Please enter a film title.');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(draft.watchedDate)) {
      setErrorMsg('Please pick a valid watched date.');
      return;
    }

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSave({
        ...draft,
        watchedYear: extractWatchedYear(draft.watchedDate),
        tags: parsedTags,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="log-modal-title" className="modal-title">
            {isEditing ? 'Edit Watch Entry' : step === 'search' ? 'Log a Film' : 'Watch Details'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {step === 'search' ? (
          <div className="modal-body">
            <div className="field">
              <label htmlFor="movie-catalog-search" className="field-label">
                Search for a movie {tmdbApiKey.trim() ? '(TMDB connected)' : ''}
              </label>
              <div className="search-box" style={{ maxWidth: '100%' }}>
                <Search size={15} />
                <input
                  id="movie-catalog-search"
                  ref={searchInputRef}
                  type="text"
                  placeholder="Type a film title — e.g. Dune, Past Lives, Heat..."
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
              </div>
              <span className="field-help">
                {tmdbApiKey.trim()
                  ? 'Auto-fills posters, release year, director, and runtime from TMDB.'
                  : 'Auto-fills posters, release year, director, and runtime. Add a free TMDB key in Settings anytime for expanded credits.'}
              </span>
            </div>

            {searchWarning && <div className="error-note">{searchWarning}</div>}

            {(searching || loadingDetail) && (
              <div className="notice-copy">
                <Loader2 size={15} />
                <span>{loadingDetail ? 'Fetching film credits...' : 'Searching catalog...'}</span>
              </div>
            )}

            {!searching && searchResults.length > 0 && (
              <div className="search-results-list">
                {searchResults.map((item) => (
                  <button
                    key={`${item.source}-${item.externalId}-${item.title}`}
                    type="button"
                    className="search-result-row"
                    onClick={() => handleSelectSearchResult(item)}
                  >
                    <div className="search-result-poster">
                      {item.posterUrl ? (
                        <img src={item.posterUrl} alt="" />
                      ) : (
                        <Film size={16} />
                      )}
                    </div>
                    <div className="search-result-info">
                      <div className="search-result-title">{item.title}</div>
                      <div className="search-result-sub">
                        <span className="mono">{item.releaseYear || '—'}</span>
                        {item.director ? ` · ${item.director}` : ''}
                        {item.runtimeMinutes > 0 ? ` · ${item.runtimeMinutes}m` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {!searching && queryText.trim().length >= 2 && searchResults.length === 0 && (
              <div className="field-help">
                No matching titles found. You can log it manually below.
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDraft((prev) => ({
                    ...prev,
                    title: queryText.trim() || prev.title,
                  }));
                  setStep('details');
                }}
              >
                <PenLine size={14} />
                Enter Manually
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              {!isEditing && (
                <div className="selected-film-strip">
                  <div className="search-result-poster">
                    {draft.posterUrl ? <img src={draft.posterUrl} alt="" /> : <Film size={16} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="search-result-title">
                      {draft.title || 'Manual Entry'}
                    </div>
                    <div className="search-result-sub">
                      {draft.releaseYear > 0 ? draft.releaseYear : 'Year optional'}
                      {draft.director ? ` · ${draft.director}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStep('search')}
                  >
                    Change Film
                  </button>
                </div>
              )}

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="log-title" className="field-label">
                    Title *
                  </label>
                  <input
                    id="log-title"
                    className="input"
                    required
                    maxLength={200}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Film title"
                  />
                </div>
                <div className="field">
                  <label htmlFor="log-watched-date" className="field-label">
                    Watched Date * (sorts into year archive)
                  </label>
                  <input
                    id="log-watched-date"
                    className="input mono"
                    type="date"
                    required
                    value={draft.watchedDate}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        watchedDate: e.target.value,
                        watchedYear: extractWatchedYear(e.target.value),
                      })
                    }
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field">
                  <label htmlFor="log-director" className="field-label">
                    Director
                  </label>
                  <input
                    id="log-director"
                    className="input"
                    maxLength={150}
                    value={draft.director}
                    onChange={(e) => setDraft({ ...draft, director: e.target.value })}
                    placeholder="e.g. Denis Villeneuve"
                  />
                </div>
                <div className="field">
                  <label htmlFor="log-release-year" className="field-label">
                    Release Year
                  </label>
                  <input
                    id="log-release-year"
                    className="input mono"
                    type="number"
                    min={1888}
                    max={2100}
                    value={draft.releaseYear || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        releaseYear: Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    placeholder="2024"
                  />
                </div>
                <div className="field">
                  <label htmlFor="log-runtime" className="field-label">
                    Runtime (min)
                  </label>
                  <input
                    id="log-runtime"
                    className="input mono"
                    type="number"
                    min={0}
                    max={1500}
                    value={draft.runtimeMinutes || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        runtimeMinutes: Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    placeholder="120"
                  />
                </div>
              </div>

              <div className="field">
                <span className="field-label">Rating</span>
                <StarRatingInput
                  value={draft.rating}
                  onChange={(next) => setDraft({ ...draft, rating: next })}
                />
              </div>

              <div className="toggle-row">
                <button
                  type="button"
                  className={`toggle-pill ${draft.liked ? 'toggle-pill--liked' : ''}`}
                  onClick={() => setDraft({ ...draft, liked: !draft.liked })}
                >
                  <Heart size={14} fill={draft.liked ? 'currentColor' : 'none'} />
                  Favorite
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${draft.rewatch ? 'toggle-pill--active' : ''}`}
                  onClick={() => setDraft({ ...draft, rewatch: !draft.rewatch })}
                >
                  <RotateCcw size={14} />
                  Rewatch
                </button>
              </div>

              <div className="field">
                <label htmlFor="log-review" className="field-label">
                  Review / Notes
                </label>
                <textarea
                  id="log-review"
                  className="textarea"
                  maxLength={5000}
                  value={draft.review}
                  onChange={(e) => setDraft({ ...draft, review: e.target.value })}
                  placeholder="Write your thoughts, favorite scenes, or who you watched it with..."
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="log-tags" className="field-label">
                    Tags (comma separated)
                  </label>
                  <input
                    id="log-tags"
                    className="input"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="theater, 35mm, criterion"
                  />
                </div>
                <div className="field">
                  <label htmlFor="log-poster" className="field-label">
                    Poster URL (HTTPS)
                  </label>
                  <input
                    id="log-poster"
                    className="input"
                    type="url"
                    maxLength={1000}
                    value={draft.posterUrl}
                    onChange={(e) => setDraft({ ...draft, posterUrl: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
              </div>

              {errorMsg && <div className="error-note">{errorMsg}</div>}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? 'Saving...'
                  : isEditing
                  ? 'Save Changes'
                  : isSignedIn
                  ? 'Save to Log'
                  : 'Sign in with Google & Save'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
