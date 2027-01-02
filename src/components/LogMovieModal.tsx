import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Heart,
  Home,
  Loader2,
  MapPin,
  PenLine,
  RotateCcw,
  ScanLine,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  MovieLog,
  MovieLogDraft,
  SearchMovieResult,
  TheaterDetails,
  TheaterSuggestion,
  WatchVenue,
} from '../types';
import {
  autocompleteTheaters,
  fetchTheaterDetails,
  fetchTmdbDetails,
  searchMoviesCatalog,
  uploadTicketStub,
} from '../services/movieService';
import { extractWatchedYear, getTodayIso, processTicketStubFile } from '../utils/format';
import { DatePickerField } from './DatePickerField';
import { StarRatingInput } from './StarRating';
import { TicketScanModal } from './TicketScanModal';

interface LogMovieModalProps {
  existingLog?: MovieLog | null;
  hasTmdbConfigured: boolean;
  hasGoogleMapsConfigured: boolean;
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
    theaterName: '',
    theaterPlaceId: '',
    ticketStubUrl: '',
    rewatch: false,
    liked: false,
  };
};

export function LogMovieModal({
  existingLog,
  hasTmdbConfigured,
  hasGoogleMapsConfigured,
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
          theaterName: existingLog.theaterName ?? '',
          theaterPlaceId: existingLog.theaterPlaceId ?? '',
          ticketStubUrl: existingLog.ticketStubUrl ?? '',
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

  // Ticket stub scan / photo upload state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [uploadingTicket, setUploadingTicket] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [enhanceScan, setEnhanceScan] = useState(true);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  async function handleScannedTicketDataUrl(dataUrl: string) {
    setTicketError('');
    setUploadingTicket(true);
    try {
      const url = await uploadTicketStub(dataUrl);
      setDraft((prev) => ({
        ...prev,
        ticketStubUrl: url,
        venue: prev.venue || 'theater',
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload scanned ticket stub.';
      setTicketError(msg);
      throw err;
    } finally {
      setUploadingTicket(false);
    }
  }

  async function handleTicketFileSelected(file: File | null) {
    if (!file) return;
    setTicketError('');
    setUploadingTicket(true);
    try {
      const processedDataUrl = await processTicketStubFile(file, enhanceScan);
      const url = await uploadTicketStub(processedDataUrl);
      setDraft((prev) => ({
        ...prev,
        ticketStubUrl: url,
        venue: prev.venue || 'theater',
      }));
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : 'Could not upload ticket stub photo.');
    } finally {
      setUploadingTicket(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  }

  // Google Maps Places API (New) theater search state (session-scoped; address never persisted)
  const [theaterSuggestions, setTheaterSuggestions] = useState<TheaterSuggestion[]>([]);
  const [theaterSearching, setTheaterSearching] = useState(false);
  const [theaterError, setTheaterError] = useState('');
  const [selectedTheaterDetails, setSelectedTheaterDetails] = useState<TheaterDetails | null>(null);
  const [loadingTheaterDetail, setLoadingTheaterDetail] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);

  function toggleVenue(target: WatchVenue) {
    setDraft((prev) => {
      const nextVenue: WatchVenue = prev.venue === target ? '' : target;
      if (nextVenue !== 'theater') {
        sessionTokenRef.current = null;
        setTheaterSuggestions([]);
        setTheaterError('');
        setSelectedTheaterDetails(null);
        return {
          ...prev,
          venue: nextVenue,
          theaterName: '',
          theaterPlaceId: '',
        };
      }
      return { ...prev, venue: nextVenue };
    });
  }

  function clearSelectedTheater() {
    sessionTokenRef.current = null;
    setSelectedTheaterDetails(null);
    setTheaterSuggestions([]);
    setTheaterError('');
    setDraft((prev) => ({
      ...prev,
      theaterName: '',
      theaterPlaceId: '',
    }));
  }

  useEffect(() => {
    if (step === 'search') {
      searchInputRef.current?.focus();
    }
  }, [step]);

  // Load live address preview if editing a log that already has a Google Place ID
  useEffect(() => {
    if (
      step !== 'details' ||
      draft.venue !== 'theater' ||
      !draft.theaterPlaceId ||
      !hasGoogleMapsConfigured ||
      selectedTheaterDetails?.placeId === draft.theaterPlaceId
    ) {
      return;
    }

    const controller = new AbortController();
    setLoadingTheaterDetail(true);
    setTheaterError('');
    fetchTheaterDetails(draft.theaterPlaceId, undefined, controller.signal)
      .then((details) => {
        setSelectedTheaterDetails(details);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setTheaterError(
            err instanceof Error ? err.message : 'Could not load live theater details from Google Maps.'
          );
        }
      })
      .finally(() => {
        setLoadingTheaterDetail(false);
      });

    return () => controller.abort();
  }, [draft.theaterPlaceId, draft.venue, hasGoogleMapsConfigured, selectedTheaterDetails?.placeId, step]);

  // Debounced Google Maps Places Autocomplete (New) for movie theaters
  useEffect(() => {
    if (
      step !== 'details' ||
      draft.venue !== 'theater' ||
      draft.theaterPlaceId ||
      !hasGoogleMapsConfigured
    ) {
      setTheaterSuggestions([]);
      setTheaterSearching(false);
      return;
    }

    const trimmed = draft.theaterName.trim();
    if (trimmed.length < 2) {
      setTheaterSuggestions([]);
      setTheaterError('');
      setTheaterSearching(false);
      return;
    }

    if (!sessionTokenRef.current) {
      sessionTokenRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const token = sessionTokenRef.current;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setTheaterSearching(true);
      setTheaterError('');
      try {
        const suggestions = await autocompleteTheaters(trimmed, token, controller.signal);
        setTheaterSuggestions(suggestions);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setTheaterSuggestions([]);
          setTheaterError(
            err instanceof Error ? err.message : 'Google Maps theater lookup failed.'
          );
        }
      } finally {
        setTheaterSearching(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft.theaterName, draft.theaterPlaceId, draft.venue, hasGoogleMapsConfigured, step]);

  async function handleSelectTheaterSuggestion(suggestion: TheaterSuggestion) {
    const token = sessionTokenRef.current ?? undefined;
    sessionTokenRef.current = null;
    setTheaterSuggestions([]);
    setTheaterError('');
    setDraft((prev) => ({
      ...prev,
      venue: 'theater',
      theaterName: suggestion.name,
      theaterPlaceId: suggestion.placeId,
    }));

    setLoadingTheaterDetail(true);
    try {
      const details = await fetchTheaterDetails(suggestion.placeId, token);
      setSelectedTheaterDetails(details);
      if (details.name) {
        setDraft((prev) => ({
          ...prev,
          theaterName: details.name,
          theaterPlaceId: details.placeId || suggestion.placeId,
        }));
      }
    } catch (err) {
      setTheaterError(
        err instanceof Error ? err.message : 'Could not fetch live theater details from Google Maps.'
      );
    } finally {
      setLoadingTheaterDetail(false);
    }
  }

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
                  <DatePickerField
                    id="log-watched-date"
                    value={draft.watchedDate}
                    onChange={(nextIso) =>
                      setDraft((prev) => ({
                        ...prev,
                        watchedDate: nextIso,
                        watchedYear: extractWatchedYear(nextIso),
                      }))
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

              {draft.venue === 'theater' && (
                <div className="field">
                  <label htmlFor="log-theater-search" className="field-label">
                    Movie Theater {hasGoogleMapsConfigured ? '(Google Maps Lookup)' : '(optional)'}
                  </label>
                  <div className="theater-picker">
                    {draft.theaterPlaceId ? (
                      <div className="theater-selected-card">
                        <div className="theater-selected-info">
                          <MapPin
                            size={15}
                            style={{ flexShrink: 0, marginTop: 2, color: 'var(--text)' }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="theater-suggestion-name">
                              {selectedTheaterDetails?.name || draft.theaterName || 'Selected Theater'}
                            </div>
                            {loadingTheaterDetail && (
                              <div
                                className="theater-suggestion-sub"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                              >
                                <Loader2 size={11} />
                                Loading live address from Google Maps...
                              </div>
                            )}
                            {!loadingTheaterDetail && selectedTheaterDetails?.formattedAddress && (
                              <div className="theater-suggestion-sub">
                                {selectedTheaterDetails.formattedAddress}
                              </div>
                            )}
                            {!loadingTheaterDetail && selectedTheaterDetails?.mapsUrl && (
                              <a
                                href={selectedTheaterDetails.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-btn"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  marginTop: 5,
                                  textTransform: 'none',
                                  letterSpacing: 0,
                                }}
                              >
                                <ExternalLink size={11} />
                                View on Google Maps
                              </a>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={clearSelectedTheater}
                          aria-label="Clear selected theater"
                          title="Change theater"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="theater-input-wrap">
                          <MapPin size={15} />
                          <input
                            id="log-theater-search"
                            type="text"
                            maxLength={200}
                            value={draft.theaterName}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                theaterName: e.target.value,
                                theaterPlaceId: '',
                              }))
                            }
                            placeholder={
                              hasGoogleMapsConfigured
                                ? 'Search Google Maps — e.g. AMC Lincoln Square, Alamo Drafthouse...'
                                : 'Type theater name (or add Google Maps API key in Settings for live lookup)'
                            }
                          />
                          {theaterSearching && <Loader2 size={14} />}
                        </div>

                        {theaterSuggestions.length > 0 && (
                          <div
                            className="theater-suggestions"
                            role="listbox"
                            aria-label="Google Maps theater suggestions"
                          >
                            {theaterSuggestions.map((s) => (
                              <button
                                key={s.placeId}
                                type="button"
                                role="option"
                                className="theater-suggestion-item"
                                onClick={() => handleSelectTheaterSuggestion(s)}
                              >
                                <MapPin
                                  size={14}
                                  style={{ flexShrink: 0, marginTop: 2, color: 'var(--silver)' }}
                                />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="theater-suggestion-name">{s.name}</div>
                                  {s.secondaryText && (
                                    <div className="theater-suggestion-sub">{s.secondaryText}</div>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {theaterError && (
                      <div className="error-note" role="alert">
                        {theaterError}
                      </div>
                    )}

                    {!draft.theaterPlaceId && (
                      <span className="field-help">
                        {hasGoogleMapsConfigured
                          ? 'Pick a theater from Google Maps to attach its Place ID and load live address & Maps link on demand, or just type any cinema name.'
                          : 'Add a Google Maps Places API (New) key in Settings to search cinemas live, or enter the theater name manually.'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Ticket Stub Capture / Scan */}
              <div className="field">
                <div className="ticket-field-header">
                  <span className="field-label" style={{ margin: 0 }}>
                    Ticket Stub (Scrapbook)
                  </span>
                  <button
                    type="button"
                    className={`ticket-enhance-toggle ${enhanceScan ? 'ticket-enhance-toggle--on' : ''}`}
                    onClick={() => setEnhanceScan((v) => !v)}
                    title="Boost contrast & clarity for printed paper ticket stubs"
                  >
                    <Sparkles size={11} />
                    {enhanceScan ? 'Scan Enhance: On' : 'Original Photo'}
                  </button>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={(e) => handleTicketFileSelected(e.target.files?.[0] ?? null)}
                />
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleTicketFileSelected(e.target.files?.[0] ?? null)}
                />

                {draft.ticketStubUrl ? (
                  <div className="ticket-preview-box">
                    <div className="ticket-preview-frame">
                      <img
                        src={draft.ticketStubUrl}
                        alt="Attached movie ticket stub"
                        className="ticket-preview-img"
                      />
                    </div>
                    <div className="ticket-preview-actions">
                      <button
                        type="button"
                        className="btn"
                        disabled={uploadingTicket}
                        onClick={() => setScannerOpen(true)}
                      >
                        <ScanLine size={13} />
                        Rescan
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={uploadingTicket}
                        onClick={() => cameraInputRef.current?.click()}
                      >
                        <Camera size={13} />
                        Photo
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={uploadingTicket}
                        onClick={() => uploadInputRef.current?.click()}
                      >
                        <Upload size={13} />
                        Replace
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={uploadingTicket}
                        onClick={() => setDraft((prev) => ({ ...prev, ticketStubUrl: '' }))}
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="ticket-dropzone">
                    {uploadingTicket ? (
                      <div className="ticket-uploading">
                        <Loader2 size={16} />
                        <span>Processing &amp; saving ticket stub...</span>
                      </div>
                    ) : (
                      <>
                        <div className="ticket-dropzone-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setScannerOpen(true)}
                          >
                            <ScanLine size={14} />
                            Scan Ticket Stub
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => cameraInputRef.current?.click()}
                          >
                            <Camera size={14} />
                            Take Photo
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => uploadInputRef.current?.click()}
                          >
                            <Upload size={14} />
                            Upload
                          </button>
                        </div>
                        <span className="field-help">
                          Use Scan Ticket Stub for live framing, cropping &amp; cleanup, or take a regular photo / upload from files.
                        </span>
                      </>
                    )}
                  </div>
                )}

                {ticketError && (
                  <div className="error-note" role="alert">
                    {ticketError}
                  </div>
                )}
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

      {scannerOpen && (
        <TicketScanModal
          onClose={() => setScannerOpen(false)}
          onComplete={handleScannedTicketDataUrl}
        />
      )}
    </div>
  );
}
