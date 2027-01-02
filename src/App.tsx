import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Grid,
  Heart,
  Home,
  List,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import {
  approveAppLogin,
  fetchAuthStatus,
  logoutSession,
} from './services/authService';
import {
  createMovieLog,
  deleteMovieLog,
  fetchMovieLogs,
  fetchSettings,
  importMovieLogsBatch,
  saveSettings,
  updateMovieLog,
} from './services/movieService';
import type {
  AuthStatus,
  AuthUser,
  MovieLog,
  MovieLogDraft,
  SortMode,
  UserSettings,
  ViewMode,
} from './types';
import {
  extractWatchedMonth,
  formatRatingNumber,
  formatRuntime,
  formatShortDate,
  MONTH_LONG,
  MONTH_SHORT,
} from './utils/format';
import { PosterCard } from './components/PosterCard';
import { StarDisplay } from './components/StarRating';
import { LogMovieModal } from './components/LogMovieModal';
import { FilmDetailModal } from './components/FilmDetailModal';
import { SettingsModal } from './components/SettingsModal';
import { TicketScrapbook } from './components/TicketScrapbook';
import { AuthScreen } from './components/AuthScreen';
import { AccountModal } from './components/AccountModal';
import { CelluloidLogo } from './components/CelluloidLogo';

const CURRENT_YEAR = new Date().getFullYear();

function getInitialAppAuthParam(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('appAuth')?.trim();
    return val || null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [appAuthRequestId, setAppAuthRequestId] = useState<string | null>(() =>
    getInitialAppAuthParam()
  );
  const [appAuthStatus, setAppAuthStatus] = useState<'idle' | 'approving' | 'approved' | 'error'>(
    'idle'
  );
  const [appAuthError, setAppAuthError] = useState('');

  const [logs, setLogs] = useState<MovieLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<UserSettings>({
    annualGoal: 52,
    tmdbApiKey: '',
    hasTmdbConfigured: false,
    hasServerTmdbKey: false,
    hasGoogleMapsKey: false,
    hasSavedGoogleMapsKey: false,
    hasServerGoogleMapsKey: false,
    allowSelfRegistration: false,
  });
  const [dataError, setDataError] = useState('');

  const [selectedYear, setSelectedYear] = useState<number | 'all'>(CURRENT_YEAR);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortMode, setSortMode] = useState<SortMode>('watched-desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [venueFilter, setVenueFilter] = useState<'' | 'theater' | 'home'>('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyRewatches, setOnlyRewatches] = useState(false);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<MovieLog | null>(null);
  const [activeLog, setActiveLog] = useState<MovieLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountModalTab, setAccountModalTab] = useState<'profile' | 'security' | 'users' | null>(
    null
  );

  const currentUser = authStatus?.authenticated ? authStatus.user : null;

  const loadAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not connect to Celluloid server.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshArchive = useCallback(async () => {
    try {
      setDataError('');
      setLoading(true);
      const [fetchedLogs, fetchedSettings] = await Promise.all([
        fetchMovieLogs(),
        fetchSettings(),
      ]);
      setLogs(fetchedLogs);
      setSettings(fetchedSettings);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load your movie archive.';
      if (msg.toLowerCase().includes('authentication required')) {
        await loadAuth();
        return;
      }
      setDataError(msg);
    } finally {
      setLoading(false);
    }
  }, [loadAuth]);

  useEffect(() => {
    loadAuth();
  }, [loadAuth]);

  useEffect(() => {
    if (currentUser) {
      refreshArchive();
    } else {
      setLogs([]);
      setLoading(false);
    }
  }, [currentUser?.id, refreshArchive]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() === 'n' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement) &&
        currentUser &&
        !logModalOpen &&
        !settingsOpen &&
        !accountModalTab &&
        !activeLog
      ) {
        e.preventDefault();
        setEditingLog(null);
        setLogModalOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accountModalTab, activeLog, currentUser, logModalOpen, settingsOpen]);

  const yearSummaryList = useMemo(() => {
    const counts = new Map<number, number>();
    counts.set(CURRENT_YEAR, 0);
    for (const item of logs) {
      if (item.watchedYear >= 1900) {
        counts.set(item.watchedYear, (counts.get(item.watchedYear) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([year, count]) => ({ year, count }));
  }, [logs]);

  const yearScopedLogs = useMemo(() => {
    if (selectedYear === 'all') return logs;
    return logs.filter((item) => item.watchedYear === selectedYear);
  }, [logs, selectedYear]);

  // Pick atmospheric TMDB backdrop from the most recently watched (or favorited) film in the active year
  const heroBackdropUrl = useMemo(() => {
    const scopedMatch =
      yearScopedLogs.find((l) => l.liked && l.backdropUrl) ||
      yearScopedLogs.find((l) => l.backdropUrl);
    if (scopedMatch?.backdropUrl) return scopedMatch.backdropUrl;
    const anyMatch = logs.find((l) => l.backdropUrl);
    return anyMatch?.backdropUrl || '';
  }, [logs, yearScopedLogs]);

  const monthlyCounts = useMemo(() => {
    const buckets = Array(12).fill(0) as number[];
    for (const item of yearScopedLogs) {
      const m = extractWatchedMonth(item.watchedDate);
      buckets[m] += 1;
    }
    return buckets;
  }, [yearScopedLogs]);

  const maxMonthlyCount = Math.max(1, ...monthlyCounts);

  const stats = useMemo(() => {
    const total = yearScopedLogs.length;
    const rated = yearScopedLogs.filter((l) => l.rating > 0);
    const avgRating =
      rated.length > 0
        ? rated.reduce((sum, l) => sum + l.rating, 0) / rated.length
        : 0;
    const totalMinutes = yearScopedLogs.reduce((sum, l) => sum + (l.runtimeMinutes || 0), 0);
    const inTheaters = yearScopedLogs.filter((l) => l.venue === 'theater').length;
    const rewatches = yearScopedLogs.filter((l) => l.rewatch).length;
    const favorites = yearScopedLogs.filter((l) => l.liked).length;
    return { total, avgRating, totalMinutes, inTheaters, rewatches, favorites };
  }, [yearScopedLogs]);

  const visibleLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = yearScopedLogs.filter((item) => {
      if (selectedMonth !== null && extractWatchedMonth(item.watchedDate) !== selectedMonth) {
        return false;
      }
      if (venueFilter && item.venue !== venueFilter) return false;
      if (onlyFavorites && !item.liked) return false;
      if (onlyRewatches && !item.rewatch) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.director.toLowerCase().includes(q) ||
        item.theaterName.toLowerCase().includes(q) ||
        item.review.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        String(item.releaseYear).includes(q)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortMode) {
        case 'watched-asc':
          return a.watchedDate.localeCompare(b.watchedDate);
        case 'rating-desc':
          if (b.rating !== a.rating) return b.rating - a.rating;
          return b.watchedDate.localeCompare(a.watchedDate);
        case 'release-desc':
          if (b.releaseYear !== a.releaseYear) return b.releaseYear - a.releaseYear;
          return b.watchedDate.localeCompare(a.watchedDate);
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'watched-desc':
        default:
          return b.watchedDate.localeCompare(a.watchedDate);
      }
    });
    return sorted;
  }, [onlyFavorites, onlyRewatches, searchTerm, selectedMonth, sortMode, venueFilter, yearScopedLogs]);

  const journalGroups = useMemo(() => {
    const groups = new Map<string, { label: string; items: MovieLog[] }>();
    for (const item of visibleLogs) {
      const mIdx = extractWatchedMonth(item.watchedDate);
      const key = `${item.watchedYear}-${String(mIdx + 1).padStart(2, '0')}`;
      const label =
        selectedYear === 'all'
          ? `${MONTH_LONG[mIdx]} ${item.watchedYear}`
          : MONTH_LONG[mIdx];
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(key, { label, items: [item] });
      }
    }
    return Array.from(groups.entries()).map(([key, val]) => ({ key, ...val }));
  }, [selectedYear, visibleLogs]);

  async function handleSaveMovie(draft: MovieLogDraft) {
    if (editingLog) {
      const updated = await updateMovieLog(editingLog.id, draft);
      setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } else {
      const created = await createMovieLog(draft);
      setLogs((prev) => [created, ...prev]);
      setSelectedYear(created.watchedYear);
      setSelectedMonth(null);
    }
    setEditingLog(null);
  }

  async function handleDeleteMovie(log: MovieLog) {
    await deleteMovieLog(log.id);
    setLogs((prev) => prev.filter((l) => l.id !== log.id));
  }

  async function handleSaveSettings(next: {
    annualGoal?: number;
    tmdbApiKey?: string;
    googleMapsApiKey?: string;
    clearGoogleMapsApiKey?: boolean;
    allowSelfRegistration?: boolean;
  }) {
    const updated = await saveSettings(next);
    setSettings(updated);
    if (next.annualGoal !== undefined && currentUser) {
      setAuthStatus((prev) =>
        prev?.user ? { ...prev, user: { ...prev.user, annualGoal: updated.annualGoal } } : prev
      );
    }
  }

  async function handleImportDrafts(
    drafts: MovieLogDraft[],
    skipDuplicates: boolean
  ): Promise<{ imported: number; skipped: number }> {
    const result = await importMovieLogsBatch(drafts, skipDuplicates);
    await refreshArchive();
    return result;
  }

  function handleAuthenticated(user: AuthUser) {
    setAuthStatus({
      needsSetup: false,
      orphanLogCount: 0,
      allowSelfRegistration: settings.allowSelfRegistration,
      authenticated: true,
      user,
    });
  }

  async function handleLogout() {
    try {
      await logoutSession();
    } finally {
      setLogs([]);
      setActiveLog(null);
      setEditingLog(null);
      setLogModalOpen(false);
      setSettingsOpen(false);
      setAccountModalTab(null);
      await loadAuth();
    }
  }

  async function handleApproveAndroidLogin() {
    if (!appAuthRequestId) return;
    setAppAuthStatus('approving');
    setAppAuthError('');
    try {
      await approveAppLogin(appAuthRequestId);
      setAppAuthStatus('approved');
      window.history.replaceState({}, '', window.location.pathname);
    } catch (err) {
      setAppAuthStatus('error');
      setAppAuthError(err instanceof Error ? err.message : 'Could not approve Android login.');
    }
  }

  if (authLoading || !authStatus) {
    return (
      <div className="auth-stage">
        <p className="empty-copy">Connecting to Celluloid...</p>
      </div>
    );
  }

  if (authStatus.needsSetup || !currentUser) {
    return (
      <AuthScreen
        authStatus={authStatus}
        appAuthRequestId={appAuthRequestId}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const showGoalBar = selectedYear !== 'all' && settings.annualGoal > 0;
  const goalPct = showGoalBar
    ? Math.min(100, Math.round((stats.total / settings.annualGoal) * 100))
    : 0;
  const hasTmdbConfigured = Boolean(
    settings.hasTmdbConfigured || settings.tmdbApiKey.trim() || settings.hasServerTmdbKey
  );
  const hasGoogleMapsConfigured = Boolean(settings.hasGoogleMapsKey);
  const userInitial = (currentUser.displayName || currentUser.username || 'U')
    .slice(0, 1)
    .toUpperCase();

  return (
    <>
      {/* Atmospheric Cinema Backdrop dissolved into pitch obsidian */}
      {heroBackdropUrl && (
        <div className="cinema-backdrop" aria-hidden="true">
          <img src={heroBackdropUrl} alt="" className="cinema-backdrop-img" />
          <div className="cinema-backdrop-scrim" />
        </div>
      )}

      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <CelluloidLogo size={32} />
            <h1 className="brand-name">Celluloid</h1>
          </div>

          <div className="topbar-actions">
            <button
              id="btn-log-film"
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingLog(null);
                setLogModalOpen(true);
              }}
            >
              <Plus size={15} strokeWidth={2.2} />
              Log Film
              <span className="kbd-hint">N</span>
            </button>

            {currentUser.role === 'admin' && (
              <button
                id="btn-users"
                type="button"
                className="btn btn-icon"
                title="Manage Users"
                aria-label="Manage Users"
                onClick={() => setAccountModalTab('users')}
              >
                <Users size={15} />
              </button>
            )}

            <button
              id="btn-settings"
              type="button"
              className="btn btn-icon"
              title="Archive Settings & Import/Export"
              aria-label="Archive Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={15} />
            </button>

            <button
              id="btn-account"
              type="button"
              className="profile-pill"
              title="Profile, 2FA, Passkeys & Security"
              onClick={() => setAccountModalTab('profile')}
            >
              <span className="profile-avatar mono" aria-hidden="true">
                {userInitial}
              </span>
              <span>{currentUser.displayName}</span>
              {currentUser.has2fa && (
                <ShieldCheck size={13} style={{ color: 'var(--silver)' }} aria-label="2FA protected" />
              )}
            </button>
          </div>
        </header>

        {appAuthRequestId && (
          <div className="notice-banner" role="region" aria-label="Android App Sign-In">
            <div className="notice-copy">
              <ShieldCheck size={16} />
              <span>
                {appAuthStatus === 'approved'
                  ? 'Android app sign-in approved! You can switch back to the Celluloid Android app now.'
                  : `Authorize the Celluloid Android app to sign in as ${currentUser.displayName} (@${currentUser.username})?`}
                {appAuthError ? ` ${appAuthError}` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {appAuthStatus !== 'approved' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={appAuthStatus === 'approving'}
                  onClick={handleApproveAndroidLogin}
                >
                  {appAuthStatus === 'approving' ? 'Approving...' : 'Approve Android Sign-In'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setAppAuthRequestId(null);
                  window.history.replaceState({}, '', window.location.pathname);
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {dataError && (
          <div className="notice-banner notice-banner--error" role="alert">
            <div className="notice-copy" style={{ color: '#ff9494' }}>
              <span>{dataError}</span>
            </div>
            <button type="button" className="btn" onClick={refreshArchive}>
              Retry
            </button>
          </div>
        )}

        {/* Underline Year Rail */}
        <nav className="year-rail-wrap" aria-label="Filter watch log by year">
          <button
            type="button"
            className={`year-tab ${selectedYear === 'all' ? 'year-tab--active' : ''}`}
            onClick={() => {
              setSelectedYear('all');
              setSelectedMonth(null);
            }}
          >
            <span className="year-tab-label">All Years</span>
            <span className="year-tab-count mono">{logs.length}</span>
          </button>

          {yearSummaryList.map(({ year, count }) => (
            <button
              key={year}
              type="button"
              className={`year-tab ${selectedYear === year ? 'year-tab--active' : ''}`}
              onClick={() => {
                setSelectedYear(year);
                setSelectedMonth(null);
              }}
            >
              <span className="year-tab-label mono">{year}</span>
              <span className="year-tab-count mono">{count}</span>
            </button>
          ))}
        </nav>

        {/* Unboxed Editorial Yearly Summary */}
        <section className="year-summary" aria-label="Yearly watch summary">
          <div>
            <div className="year-heading-row">
              <h2 className="year-headline">
                {selectedYear === 'all' ? 'All Time' : selectedYear}
              </h2>
              <span className="year-film-total mono">
                {stats.total} {stats.total === 1 ? 'film' : 'films'}
              </span>
            </div>

            {showGoalBar && (
              <div className="year-goal-wrap">
                <div className="year-goal-label">
                  <span>Annual goal</span>
                  <span className="mono">
                    {stats.total} / {settings.annualGoal} · {goalPct}%
                  </span>
                </div>
                <div className="year-goal-bar">
                  <div className="year-goal-fill" style={{ width: `${goalPct}%` }} />
                </div>
              </div>
            )}

            <div className="year-metrics">
              <div className="metric-item">
                <span className="metric-value mono">{formatRatingNumber(stats.avgRating)}</span>
                <span className="metric-label">Avg Rating</span>
              </div>
              <div className="metric-item">
                <span className="metric-value mono">{formatRuntime(stats.totalMinutes)}</span>
                <span className="metric-label">Watch Time</span>
              </div>
              <div className="metric-item">
                <span className="metric-value mono">{stats.inTheaters}</span>
                <span className="metric-label">In Theaters</span>
              </div>
              <div className="metric-item">
                <span className="metric-value mono">{stats.favorites}</span>
                <span className="metric-label">Favorites</span>
              </div>
              <div className="metric-item">
                <span className="metric-value mono">{stats.rewatches}</span>
                <span className="metric-label">Rewatches</span>
              </div>
            </div>
          </div>

          <div className="cadence-wrap">
            <div className="cadence-header">
              <span>Monthly cadence</span>
              {selectedMonth !== null ? (
                <button
                  type="button"
                  className="text-btn"
                  style={{ color: 'var(--text)', textTransform: 'none', letterSpacing: 0 }}
                  onClick={() => setSelectedMonth(null)}
                >
                  {MONTH_LONG[selectedMonth]} · Clear
                </button>
              ) : (
                <span style={{ textTransform: 'none', letterSpacing: 0 }}>Click a month to filter</span>
              )}
            </div>
            <div className="cadence-bars" role="group" aria-label="Movies watched by month">
              {monthlyCounts.map((count, idx) => {
                const pct =
                  count === 0 ? 5 : Math.max(16, Math.round((count / maxMonthlyCount) * 100));
                const isSelected = selectedMonth === idx;
                return (
                  <button
                    key={MONTH_SHORT[idx]}
                    type="button"
                    className={`cadence-col ${isSelected ? 'cadence-col--selected' : ''} ${
                      count > 0 ? 'cadence-col--has-data' : ''
                    }`}
                    title={`${MONTH_LONG[idx]}: ${count} ${count === 1 ? 'film' : 'films'}`}
                    onClick={() => setSelectedMonth(isSelected ? null : idx)}
                  >
                    <span className="cadence-count-top mono">{count > 0 ? count : '·'}</span>
                    <div className="cadence-bar-track">
                      <div
                        className="cadence-bar-fill"
                        style={{ height: `${pct}%`, opacity: count === 0 ? 0.22 : 1 }}
                      />
                    </div>
                    <span className="cadence-month mono">{MONTH_SHORT[idx][0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Filter & View Toolbar */}
        <div className="toolbar">
          <div className="toolbar-left">
            <div className="search-box">
              <Search size={14} />
              <input
                id="archive-search"
                type="text"
                placeholder="Filter by title, director, theater, tag, or review..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="toolbar-right">
            <button
              type="button"
              className={`filter-chip ${venueFilter === 'theater' ? 'filter-chip--active' : ''}`}
              onClick={() => setVenueFilter((v) => (v === 'theater' ? '' : 'theater'))}
            >
              <Ticket size={13} />
              Theater
            </button>

            <button
              type="button"
              className={`filter-chip ${venueFilter === 'home' ? 'filter-chip--active' : ''}`}
              onClick={() => setVenueFilter((v) => (v === 'home' ? '' : 'home'))}
            >
              <Home size={13} />
              Home
            </button>

            <button
              type="button"
              className={`filter-chip ${onlyFavorites ? 'filter-chip--active' : ''}`}
              onClick={() => setOnlyFavorites((v) => !v)}
            >
              <Heart size={13} fill={onlyFavorites ? 'currentColor' : 'none'} />
              Favorites
            </button>

            <button
              type="button"
              className={`filter-chip ${onlyRewatches ? 'filter-chip--active' : ''}`}
              onClick={() => setOnlyRewatches((v) => !v)}
            >
              <RotateCcw size={13} />
              Rewatches
            </button>

            <select
              aria-label="Sort films"
              className="select-control"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
            >
              <option value="watched-desc">Watched: Newest</option>
              <option value="watched-asc">Watched: Oldest</option>
              <option value="rating-desc">Rating: Highest</option>
              <option value="release-desc">Release Year</option>
              <option value="title-asc">Title: A–Z</option>
            </select>

            <div className="segmented" role="group" aria-label="View layout">
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'grid' ? 'segmented-btn--active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                <Grid size={13} />
                Posters
              </button>
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'journal' ? 'segmented-btn--active' : ''}`}
                onClick={() => setViewMode('journal')}
              >
                <List size={13} />
                Journal
              </button>
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'scrapbook' ? 'segmented-btn--active' : ''}`}
                onClick={() => setViewMode('scrapbook')}
              >
                <Ticket size={13} />
                Scrapbook
                {yearScopedLogs.filter((l) => Boolean(l.ticketStubUrl)).length > 0 && (
                  <span className="mono" style={{ opacity: 0.72, fontSize: 11 }}>
                    ({yearScopedLogs.filter((l) => Boolean(l.ticketStubUrl)).length})
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <main>
          {loading ? (
            <div className="empty-state">
              <p className="empty-copy">Loading your watch archive...</p>
            </div>
          ) : viewMode === 'scrapbook' ? (
            <TicketScrapbook
              logs={visibleLogs}
              selectedYear={selectedYear}
              onSelectLog={setActiveLog}
              onEditLog={(log) => {
                setEditingLog(log);
                setLogModalOpen(true);
              }}
              onLogNew={() => {
                setEditingLog(null);
                setLogModalOpen(true);
              }}
            />
          ) : visibleLogs.length === 0 ? (
            <div className="empty-state">
              <h3 className="empty-title">
                {selectedYear === 'all'
                  ? 'Your archive is empty'
                  : `No films logged in ${selectedYear}`}
              </h3>
              <p className="empty-copy">
                {searchTerm || venueFilter || onlyFavorites || onlyRewatches || selectedMonth !== null
                  ? 'No entries match your active filters. Try clearing a filter or switching years.'
                  : 'Log your first film to start tracking your year, or import a Letterboxd CSV in Settings.'}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setEditingLog(null);
                  setLogModalOpen(true);
                }}
              >
                <Plus size={15} />
                Log a Film
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="poster-grid">
              {visibleLogs.map((log) => (
                <PosterCard key={log.id} log={log} onSelect={setActiveLog} />
              ))}
            </div>
          ) : (
            <div className="journal-list">
              {journalGroups.map((group) => (
                <section key={group.key}>
                  <div className="journal-group-header">
                    <h3 className="journal-group-title">{group.label}</h3>
                    <span className="journal-group-count mono">
                      {group.items.length} {group.items.length === 1 ? 'film' : 'films'}
                    </span>
                  </div>
                  {group.items.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      className="journal-row"
                      onClick={() => setActiveLog(log)}
                    >
                      <div className="journal-date-col">
                        <span className="journal-day mono">{formatShortDate(log.watchedDate)}</span>
                        <span className="journal-year-small mono">{log.watchedYear}</span>
                      </div>

                      <div className="journal-thumb">
                        {log.posterUrl ? (
                          <img src={log.posterUrl} alt="" loading="lazy" />
                        ) : (
                          <span>{log.title.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>

                      <div className="journal-body">
                        <div className="journal-title-line">
                          <span className="journal-title">{log.title}</span>
                          {log.releaseYear > 0 && (
                            <span className="journal-release mono">{log.releaseYear}</span>
                          )}
                        </div>
                        {(log.director || (log.venue === 'theater' && log.theaterName)) && (
                          <div className="journal-director">
                            {[
                              log.director,
                              log.venue === 'theater' && log.theaterName ? log.theaterName : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {log.review && <p className="journal-review-excerpt">{log.review}</p>}
                        {log.tags.length > 0 && (
                          <div className="journal-tags">
                            {log.tags.map((t) => (
                              <span key={t} className="tag-pill tag-pill--tag">
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="journal-right">
                        <StarDisplay rating={log.rating} size={13} />
                        <div className="journal-flags">
                          {log.venue === 'theater' && (
                            <Ticket size={13} aria-label={log.theaterName || 'Movie Theater'} />
                          )}
                          {log.venue === 'home' && <Home size={13} aria-label="At Home" />}
                          {log.liked && (
                            <Heart size={13} className="flag-liked" fill="currentColor" />
                          )}
                          {log.rewatch && <RotateCcw size={13} />}
                        </div>
                      </div>
                    </button>
                  ))}
                </section>
              ))}
            </div>
          )}
        </main>

        {logModalOpen && (
          <LogMovieModal
            existingLog={editingLog}
            hasTmdbConfigured={hasTmdbConfigured}
            hasGoogleMapsConfigured={hasGoogleMapsConfigured}
            onClose={() => {
              setLogModalOpen(false);
              setEditingLog(null);
            }}
            onSave={handleSaveMovie}
          />
        )}

        {activeLog && (
          <FilmDetailModal
            log={activeLog}
            hasGoogleMapsConfigured={hasGoogleMapsConfigured}
            onClose={() => setActiveLog(null)}
            onEdit={(logToEdit) => {
              setEditingLog(logToEdit);
              setLogModalOpen(true);
            }}
            onDelete={handleDeleteMovie}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            settings={settings}
            isAdmin={currentUser.role === 'admin'}
            logs={logs}
            onClose={() => setSettingsOpen(false)}
            onSaveSettings={handleSaveSettings}
            onImportDrafts={handleImportDrafts}
            onLogsUpdated={setLogs}
          />
        )}

        {accountModalTab && (
          <AccountModal
            currentUser={currentUser}
            initialTab={accountModalTab}
            allowSelfRegistration={settings.allowSelfRegistration}
            onClose={() => setAccountModalTab(null)}
            onUserUpdated={(updatedUser) => {
              setAuthStatus((prev) =>
                prev ? { ...prev, user: updatedUser } : prev
              );
              setSettings((prev) => ({ ...prev, annualGoal: updatedUser.annualGoal }));
            }}
            onToggleSelfRegistration={async (allow) => {
              await handleSaveSettings({ allowSelfRegistration: allow });
            }}
            onLogout={handleLogout}
          />
        )}
      </div>
    </>
  );
}
