import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Heart,
  Home,
  Loader2,
  PenLine,
  RotateCcw,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import type { MovieLog, MovieLogDraft, SearchMovieResult, WatchVenue } from '../types';
import { fetchTmdbDetails, searchMoviesCatalog } from '../services/movieService';
import { extractWatchedYear, getTodayIso } from '../utils/format';
import { StarRatingInput } from './StarRating';

interface LogMovieModalProps {
  existingLog?: MovieLog | null;
  hasTmdbConfigured: boolean;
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
    venue: '',
    rewatch: false,
    liked: false,
  };
};

export function LogMovieModal({
  existingLog,
  hasTmdbConfigured,
  onClose,
  onSave,
}: LogMovieModalProps) {
  const isEditing = Boolean(existingLog);
  const [step, setStep] = useState<'search' | 'details'>(isEditing ? 'details' : 'search');
  const [showMetadata, setShowMetadata] = useState(isEditing);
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
          venue: existingLog.venue ?? '',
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

  function toggleVenue(target: WatchVenue) {
    setDraft((prev) => ({ ...prev, venue: prev.venue === target ? '' : target }));
  }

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
        const res = await searchMoviesCatalog(trimmed, controller.signal);
        setSearchResults(res.results);
        if (res.warning) setSearchWarning(res.warning);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchWarning('Could not reach movie catalog. You can still enter the film manually.');
        }
      } finally {
        setSearching(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [queryText, step]);

  async function handleSelectSearchResult(item: SearchMovieResult) {
    let enriched = item;
    if (item.source === 'tmdb' && item.tmdbId > 0) {
      setLoadingDetail(true);
      try {
        const detail = await fetchTmdbDetails(item.tmdbId);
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
    setShowMetadata(false);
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
      <div className="modal-panel modal-panel--wide">
        <div className="modal-header">
          <h2 id="log-modal-title" className="modal-title">
            {isEditing ? 'Edit Watch Entry' : step === 'search' ? 'Log a Film' : 'Record Viewing'}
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
              <label htmlFor="movie-catalog-search" className="sr-only">
                Search movies
              </label>
              <div className="picker-search-wrap">
                <Search size={17} />
                <input
                  id="movie-catalog-search"
                  ref={searchInputRef}
                  type="text"
                  className="picker-search-input"
                  placeholder={
                    hasTmdbConfigured
                      ? 'Search TMDB — e.g. Dune, Past Lives, Heat...'
                      : 'Search for a film title — e.g. Dune, Past Lives, Heat...'
                  }
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
              </div>
              <span className="field-help">
                {hasTmdbConfigured
                  ? 'TMDB connected — select any poster below to auto-fill artwork, backdrop, director, and runtime.'
                  : 'Select a film below to auto-fill metadata, or add a free TMDB key in Settings for full credits & backdrops.'}
              </span>
            </div>

            {searchWarning && <div className="error-note">{searchWarning}</div>}

            {(searching || loadingDetail) && (
              <div className="notice-copy">
                <Loader2 size={15} />
                <span>{loadingDetail ? 'Loading full credits & backdrop...' : 'Searching catalog...'}</span>
              </div>
            )}

            {!searching && searchResults.length > 0 && (
              <div className="picker-grid">
                {searchResults.map((item) => (
                  <button
                    key={`${item.source}-${item.externalId}-${item.title}`}
                    type="button"
                    className="picker-card"
                    onClick={() => handleSelectSearchResult(item)}
                  >
                    <div className="picker-poster">
                      {item.posterUrl ? (
                        <img src={item.posterUrl} alt={`${item.title} poster`} loading="lazy" />
                      ) : (
                        <Film size={22} />
                      )}
                    </div>
                    <div className="picker-title">{item.title}</div>
                    <div className="picker-year mono">{item.releaseYear || '—'}</div>
                  </button>
                ))}
              </div>
            )}

            {!searching && queryText.trim().length >= 2 && searchResults.length === 0 && (
              <div className="field-help">
                No matching titles found. You can log it manually below.
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: 8,
                borderTop: '1px solid var(--border)',
              }}
            >
              <span className="field-help">Can’t find an obscure or short film?</span>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDraft((prev) => ({
                    ...prev,
                    title: queryText.trim() || prev.title,
                  }));
                  setShowMetadata(true);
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
              {/* Atmospheric Selected Film Strip */}
              <div className="selected-film-hero">
                {draft.backdropUrl && (
                  <img src={draft.backdropUrl} alt="" className="selected-film-hero-bg" />
                )}
                <div className="selected-film-hero-inner">
                  <div className="selected-film-thumb">
                    {draft.posterUrl ? <img src={draft.posterUrl} alt="" /> : <Film size={18} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: 26,
                        lineHeight: 1.08,
                        color: 'var(--text)',
                      }}
                    >
                      {draft.title || 'Manual Entry'}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--silver)', marginTop: 3 }}>
                      <span className="mono">{draft.releaseYear > 0 ? draft.releaseYear : 'Year optional'}</span>
                      {draft.director ? ` · ${draft.director}` : ''}
                      {draft.runtimeMinutes > 0 ? ` · ${draft.runtimeMinutes}m` : ''}
                    </div>
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setStep('search')}
                    >
                      Change
                    </button>
                  )}
                </div>
              </div>

              {/* Fast Watch Inputs */}
              <div className="form-grid-2">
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

                <div className="field">
                  <span className="field-label">Rating</span>
                  <div style={{ paddingTop: 4 }}>
                    <StarRatingInput
                      value={draft.rating}
                      onChange={(next) => setDraft({ ...draft, rating: next })}
                    />
                  </div>
                </div>
              </div>

              <div className="field">
                <span className="field-label">Where did you watch it?</span>
                <div className="toggle-row">
                  <button
                    type="button"
                    className={`toggle-pill ${draft.venue === 'home' ? 'toggle-pill--active' : ''}`}
                    onClick={() => toggleVenue('home')}
                  >
                    <Home size={14} />
                    At Home
                  </button>
                  <button
                    type="button"
                    className={`toggle-pill ${draft.venue === 'theater' ? 'toggle-pill--active' : ''}`}
                    onClick={() => toggleVenue('theater')}
                  >
                    <Ticket size={14} />
                    Movie Theater
                  </button>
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
                  placeholder="Write your thoughts, standout moments, or where you saw it..."
                />
              </div>

              <div className="field">
                <label htmlFor="log-tags" className="field-label">
                  Tags (comma separated)
                </label>
                <input
                  id="log-tags"
                  className="input"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="theater, 35mm, criterion, with friends"
                />
              </div>

              {/* Collapsible Film Metadata */}
              <div className="collapsible-meta">
                <button
                  type="button"
                  className="collapsible-toggle"
                  onClick={() => setShowMetadata((v) => !v)}
                >
                  {showMetadata ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {showMetadata ? 'Hide film metadata' : 'Edit film metadata (title, director, poster)'}
                </button>

                {showMetadata && (
                  <>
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
                    </div>

                    <div className="form-grid-3">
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
                      <div className="field">
                        <label htmlFor="log-poster" className="field-label">
                          Poster URL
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
                  </>
                )}
              </div>

              {errorMsg && <div className="error-note">{errorMsg}</div>}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save to Log'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
