import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Clapperboard,
  Film,
  Grid,
  Heart,
  List,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Settings,
} from 'lucide-react';
import { auth, getStandaloneUrl, signInWithGoogle, signOutUser } from './firebase';
import { PREVIEW_LOGS } from './data/previewLogs';
import {
  createMovieLog,
  deleteMovieLog,
  saveUserPreferences,
  subscribeMovieLogs,
  subscribeUserPreferences,
  updateMovieLog,
} from './services/movieService';
import type { MovieLog, MovieLogDraft, SortMode, UserPreference, ViewMode } from './types';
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

const CURRENT_YEAR = new Date().getFullYear();

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showBrowserFallback, setShowBrowserFallback] = useState(
    () => typeof window !== 'undefined' && window.self !== window.top
  );

  const [logs, setLogs] = useState<MovieLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [preferences, setPreferences] = useState<UserPreference>({
    ownerId: '',
    annualGoal: 52,
    tmdbApiKey: '',
    updatedAt: '',
  });
  const [dataError, setDataError] = useState('');

  const [selectedYear, setSelectedYear] = useState<number | 'all'>(CURRENT_YEAR);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortMode, setSortMode] = useState<SortMode>('watched-desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyRewatches, setOnlyRewatches] = useState(false);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<MovieLog | null>(null);
  const [activeLog, setActiveLog] = useState<MovieLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
    }
  }, []);

  useEffect(() => {
    let unsubLogs: (() => void) | null = null;
    let unsubPrefs: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      unsubLogs?.();
      unsubPrefs?.();
      unsubLogs = null;
      unsubPrefs = null;

      setUser(nextUser);
      setAuthReady(true);
      setDataError('');

      if (!nextUser) {
        setLogs([]);
        setLogsLoading(false);
        setPreferences({ ownerId: '', annualGoal: 52, tmdbApiKey: '', updatedAt: '' });
        return;
      }

      setLogsLoading(true);
      unsubLogs = subscribeMovieLogs(
        nextUser.uid,
        (items) => {
          setLogs(items);
          setLogsLoading(false);
        },
        (err) => {
          setDataError(err.message);
          setLogsLoading(false);
        }
      );

      unsubPrefs = subscribeUserPreferences(
        nextUser.uid,
        (prefs) => setPreferences(prefs),
        (err) => setDataError(err.message)
      );
    });

    return () => {
      unsubLogs?.();
      unsubPrefs?.();
      unsubAuth();
    };
  }, []);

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
        !logModalOpen &&
        !settingsOpen &&
        !activeLog
      ) {
        e.preventDefault();
        setEditingLog(null);
        setLogModalOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLog, logModalOpen, settingsOpen]);

  const isPreview = authReady && !user;
  const activeDataset = isPreview ? PREVIEW_LOGS : logs;

  // Compute sorted list of years and exact movie counts per year
  const yearSummaryList = useMemo(() => {
    const counts = new Map<number, number>();
    counts.set(CURRENT_YEAR, 0);
    for (const item of activeDataset) {
      if (item.watchedYear >= 1900) {
        counts.set(item.watchedYear, (counts.get(item.watchedYear) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([year, count]) => ({ year, count }));
  }, [activeDataset]);

  // If the selected year has no logs and another year does, still let user inspect empty current year cleanly
  const yearScopedLogs = useMemo(() => {
    if (selectedYear === 'all') return activeDataset;
    return activeDataset.filter((item) => item.watchedYear === selectedYear);
  }, [activeDataset, selectedYear]);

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
    const rewatches = yearScopedLogs.filter((l) => l.rewatch).length;
    const favorites = yearScopedLogs.filter((l) => l.liked).length;
    return { total, avgRating, totalMinutes, rewatches, favorites };
  }, [yearScopedLogs]);

  const visibleLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = yearScopedLogs.filter((item) => {
      if (selectedMonth !== null && extractWatchedMonth(item.watchedDate) !== selectedMonth) {
        return false;
      }
      if (onlyFavorites && !item.liked) return false;
      if (onlyRewatches && !item.rewatch) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.director.toLowerCase().includes(q) ||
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
  }, [onlyFavorites, onlyRewatches, searchTerm, selectedMonth, sortMode, yearScopedLogs]);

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

  async function ensureSignedIn(): Promise<User> {
    if (auth.currentUser) return auth.currentUser;
    setAuthError('');
    try {
      const signedIn = await signInWithGoogle();
      if (!signedIn) {
        throw new Error('Redirecting to localhost for sign-in...');
      }
      return signedIn;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (POPUP_FALLBACK_CODES.has(code)) {
        setShowBrowserFallback(true);
      }
      const message = err instanceof Error ? err.message : 'Sign-in did not complete.';
      setAuthError(message);
      throw err;
    }
  }

  async function handleSignInClick() {
    try {
      await ensureSignedIn();
    } catch {
      // Error surfaced via authError state
    }
  }

  async function handleSaveMovie(draft: MovieLogDraft) {
    const currentUser = await ensureSignedIn();
    if (editingLog) {
      await updateMovieLog(editingLog.id, currentUser.uid, editingLog.createdAt, draft);
    } else {
      await createMovieLog(currentUser.uid, draft);
      setSelectedYear(draft.watchedYear);
      setSelectedMonth(null);
    }
    setEditingLog(null);
  }

  async function handleDeleteMovie(log: MovieLog) {
    if (!auth.currentUser) return;
    await deleteMovieLog(log.id);
  }

  async function handleSavePrefs(next: { annualGoal: number; tmdbApiKey: string }) {
    const currentUser = await ensureSignedIn();
    await saveUserPreferences(currentUser.uid, next);
  }

  async function handleImportDrafts(drafts: MovieLogDraft[]): Promise<number> {
    const currentUser = await ensureSignedIn();
    let count = 0;
    for (const draft of drafts) {
      await createMovieLog(currentUser.uid, draft);
      count++;
    }
    return count;
  }

  const showGoalBar = selectedYear !== 'all' && preferences.annualGoal > 0;
  const goalPct = showGoalBar
    ? Math.min(100, Math.round((stats.total / preferences.annualGoal) * 100))
    : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Clapperboard size={16} strokeWidth={1.8} />
          </div>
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

          {user ? (
            <>
              <div className="user-chip" title={user.email ?? undefined}>
                {user.photoURL ? (
                  <img src={user.photoURL} alt="" className="user-avatar" />
                ) : (
                  <Film size={14} />
                )}
                <span>{user.displayName?.split(' ')[0] || 'Account'}</span>
              </div>
              <button
                id="btn-sign-out"
                type="button"
                className="btn btn-ghost btn-icon"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => signOutUser()}
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <button
              id="btn-sign-in"
              type="button"
              className="btn"
              onClick={handleSignInClick}
            >
              <LogIn size={14} />
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      {isPreview && (
        <div className="notice-banner" role="status">
          <div className="notice-copy">
            <span>
              <strong>Preview Archive</strong> — Explore how your yearly log looks, then sign in with Google or click <strong>Log Film</strong> to start your personal catalog.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {showBrowserFallback && (
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="standalone-link"
              >
                Open in Browser to Sign In
              </a>
            )}
            <button type="button" className="btn btn-primary" onClick={handleSignInClick}>
              Sign in with Google
            </button>
          </div>
        </div>
      )}

      {(authError || dataError) && (
        <div className="notice-banner notice-banner--error" role="alert">
          <div className="notice-copy" style={{ color: '#f49b93' }}>
            <span>{authError || dataError}</span>
          </div>
          {showBrowserFallback && (
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="standalone-link"
            >
              Open in Browser to Sign In
            </a>
          )}
        </div>
      )}

      {/* Year Rail */}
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
          <span className="year-tab-count mono">{activeDataset.length}</span>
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

      {/* Yearly Ledger Summary */}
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
                  {stats.total} / {preferences.annualGoal} ({goalPct}%)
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
                style={{ color: 'var(--accent)' }}
                onClick={() => setSelectedMonth(null)}
              >
                Showing {MONTH_LONG[selectedMonth]} · Clear
              </button>
            ) : (
              <span>Click a month to filter</span>
            )}
          </div>
          <div className="cadence-bars" role="group" aria-label="Movies watched by month">
            {monthlyCounts.map((count, idx) => {
              const pct = count === 0 ? 4 : Math.max(14, Math.round((count / maxMonthlyCount) * 100));
              const isSelected = selectedMonth === idx;
              return (
                <button
                  key={MONTH_SHORT[idx]}
                  type="button"
                  className={`cadence-col ${isSelected ? 'cadence-col--selected' : ''}`}
                  title={`${MONTH_LONG[idx]}: ${count} ${count === 1 ? 'film' : 'films'}`}
                  onClick={() => setSelectedMonth(isSelected ? null : idx)}
                >
                  <div className="cadence-bar-track">
                    <div
                      className="cadence-bar-fill"
                      style={{ height: `${pct}%`, opacity: count === 0 ? 0.2 : 1 }}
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
              placeholder="Filter by title, director, tag, or review..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="toolbar-right">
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
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main>
        {logsLoading ? (
          <div className="empty-state">
            <p className="empty-copy">Loading your watch archive...</p>
          </div>
        ) : visibleLogs.length === 0 ? (
          <div className="empty-state">
            <h3 className="empty-title">
              {selectedYear === 'all'
                ? 'Your archive is empty'
                : `No films logged in ${selectedYear}`}
            </h3>
            <p className="empty-copy">
              {searchTerm || onlyFavorites || onlyRewatches || selectedMonth !== null
                ? 'No entries match your active filters. Try clearing a filter or switching years.'
                : 'Log your first film to start building your personal cinema diary, or import a Letterboxd CSV in Settings.'}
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
                      {log.director && <div className="journal-director">{log.director}</div>}
                      {log.review && <p className="journal-review-excerpt">{log.review}</p>}
                      {log.tags.length > 0 && (
                        <div className="journal-tags">
                          {log.tags.map((t) => (
                            <span key={t} className="tag-pill">
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="journal-right">
                      <StarDisplay rating={log.rating} size={13} />
                      <div className="journal-flags">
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
          tmdbApiKey={preferences.tmdbApiKey}
          isSignedIn={Boolean(user)}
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
          isPreview={isPreview}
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
          preferences={preferences}
          logs={activeDataset}
          isSignedIn={Boolean(user)}
          onClose={() => setSettingsOpen(false)}
          onSavePreferences={handleSavePrefs}
          onImportDrafts={handleImportDrafts}
        />
      )}
    </div>
  );
}
