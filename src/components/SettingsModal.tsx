import { useMemo, useState } from 'react';
import {
  CopyX,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DuplicateScanResult, MovieLog, MovieLogDraft, UserSettings } from '../types';
import {
  enrichMovieLogs,
  removeDuplicateLogs,
  scanDuplicateLogs,
} from '../services/movieService';
import {
  exportLogsToCsv,
  formatRatingNumber,
  parseLetterboxdCsv,
  triggerFileDownload,
} from '../utils/format';

interface SettingsModalProps {
  settings: UserSettings;
  isAdmin: boolean;
  logs: MovieLog[];
  onClose: () => void;
  onSaveSettings: (next: {
    annualGoal?: number;
    tmdbApiKey?: string;
    googleMapsApiKey?: string;
    clearGoogleMapsApiKey?: boolean;
    allowSelfRegistration?: boolean;
  }) => Promise<void>;
  onImportDrafts: (
    drafts: MovieLogDraft[],
    skipDuplicates: boolean
  ) => Promise<{ imported: number; skipped: number }>;
  onLogsUpdated: (nextLogs: MovieLog[]) => void;
}

export function SettingsModal({
  settings,
  isAdmin,
  logs,
  onClose,
  onSaveSettings,
  onImportDrafts,
  onLogsUpdated,
}: SettingsModalProps) {
  const [annualGoal, setAnnualGoal] = useState(settings.annualGoal);
  const [tmdbApiKey, setTmdbApiKey] = useState(settings.tmdbApiKey);
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [skipImportDuplicates, setSkipImportDuplicates] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Archive Maintenance state
  const [enriching, setEnriching] = useState(false);
  const [enrichSummary, setEnrichSummary] = useState('');
  const [scanningDups, setScanningDups] = useState(false);
  const [removingDups, setRemovingDups] = useState(false);
  const [dupResult, setDupResult] = useState<DuplicateScanResult | null>(null);

  const missingMetadataCount = useMemo(
    () =>
      logs.filter(
        (l) =>
          !l.posterUrl ||
          !l.backdropUrl ||
          !l.director ||
          !l.runtimeMinutes ||
          l.genres.length === 0 ||
          !l.tmdbId
      ).length,
    [logs]
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await onSaveSettings({
        annualGoal,
        ...(isAdmin ? { tmdbApiKey } : {}),
        ...(isAdmin && googleMapsApiKey.trim()
          ? { googleMapsApiKey: googleMapsApiKey.trim() }
          : {}),
      });
      setGoogleMapsApiKey('');
      setStatusMsg('Settings saved to your local database.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClearGoogleMapsKey() {
    if (!isAdmin) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await onSaveSettings({
        annualGoal,
        tmdbApiKey,
        clearGoogleMapsApiKey: true,
      });
      setGoogleMapsApiKey('');
      setStatusMsg('Saved Google Maps API key cleared.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not clear Google Maps key.');
    } finally {
      setSaving(false);
    }
  }

  async function handleLetterboxdImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const text = await file.text();
      const drafts = parseLetterboxdCsv(text);
      if (drafts.length === 0) {
        setErrorMsg('No movie entries found in that CSV. Try uploading diary.csv or watched.csv.');
        return;
      }
      const { imported, skipped } = await onImportDrafts(drafts, skipImportDuplicates);
      setDupResult(null);
      const skipNote =
        skipped > 0 ? ` (skipped ${skipped} duplicate${skipped === 1 ? '' : 's'})` : '';
      setStatusMsg(
        `Imported ${imported} film${imported === 1 ? '' : 's'}${skipNote}. Run "Scan & Update Missing" below to pull in posters and metadata.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  async function handleEnrichMetadata(forceAll: boolean) {
    setEnriching(true);
    setEnrichSummary('');
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await enrichMovieLogs(forceAll);
      onLogsUpdated(res.logs);
      const srcLabel = res.source === 'tmdb' ? 'TMDB' : 'built-in catalog';
      if (res.scanned === 0) {
        setEnrichSummary('All films already have posters and metadata populated.');
      } else {
        const failPart = res.failed > 0 ? ` · ${res.failed} unmatched` : '';
        setEnrichSummary(
          `Updated ${res.updated} of ${res.scanned} scanned film${res.scanned === 1 ? '' : 's'} via ${srcLabel}${failPart}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update film metadata.');
    } finally {
      setEnriching(false);
    }
  }

  async function handleScanDuplicates() {
    setScanningDups(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await scanDuplicateLogs();
      setDupResult(res);
      if (res.duplicateCount === 0) {
        setStatusMsg('No non-rewatch duplicate films found in your archive.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not scan for duplicates.');
    } finally {
      setScanningDups(false);
    }
  }

  async function handleRemoveDuplicates() {
    setRemovingDups(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await removeDuplicateLogs(true);
      onLogsUpdated(res.logs);
      setDupResult({ groupCount: 0, duplicateCount: 0, groups: [] });
      setStatusMsg(
        res.removed > 0
          ? `Removed ${res.removed} duplicate entr${res.removed === 1 ? 'y' : 'ies'} across ${res.groupsCleaned} film${res.groupsCleaned === 1 ? '' : 's'} (rewatches preserved; ratings, reviews & stubs merged).`
          : 'No non-rewatch duplicates needed removal.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove duplicates.');
    } finally {
      setRemovingDups(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !enriching && !removingDups) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="settings-modal-title" className="modal-title">
            Archive Settings &amp; Data
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            disabled={enriching || removingDups}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <form className="settings-section" onSubmit={handleSave}>
            <h3 className="settings-heading">
              {isAdmin ? 'Yearly Goal & Server Metadata Integrations' : 'Yearly Goal'}
            </h3>

            <div className="field">
              <label htmlFor="pref-goal" className="field-label">
                Annual Movie Goal (films per year, 0 to hide)
              </label>
              <input
                id="pref-goal"
                className="input mono"
                type="number"
                min={0}
                max={1000}
                value={annualGoal}
                onChange={(e) => setAnnualGoal(Number.parseInt(e.target.value, 10) || 0)}
              />
            </div>

            {isAdmin ? (
              <>
                <div className="field">
                  <label htmlFor="pref-tmdb" className="field-label">
                    TMDB API Key or Read Access Token (server-wide, optional)
                  </label>
                  <input
                    id="pref-tmdb"
                    className="input mono"
                    type="password"
                    maxLength={300}
                    value={tmdbApiKey}
                    onChange={(e) => setTmdbApiKey(e.target.value)}
                    placeholder={
                      settings.hasServerTmdbKey
                        ? 'Configured via server TMDB_API_KEY env var'
                        : 'Paste your free TMDB key or token'
                    }
                  />
                  <span className="field-help">
                    Shared across all users on this server so both Web and Android auto-fill posters, directors, and runtimes from TMDB.
                  </span>
                </div>

                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label htmlFor="pref-gmaps" className="field-label">
                      Google Maps API Key — Theater Search (server-wide, optional)
                    </label>
                    {settings.hasSavedGoogleMapsKey && (
                      <button
                        type="button"
                        className="text-btn"
                        onClick={handleClearGoogleMapsKey}
                        disabled={saving}
                      >
                        Clear saved key
                      </button>
                    )}
                  </div>
                  <input
                    id="pref-gmaps"
                    className="input mono"
                    type="password"
                    maxLength={300}
                    value={googleMapsApiKey}
                    onChange={(e) => setGoogleMapsApiKey(e.target.value)}
                    placeholder={
                      settings.hasSavedGoogleMapsKey
                        ? 'Saved on server — paste a new key to replace'
                        : settings.hasServerGoogleMapsKey
                        ? 'Configured via server GOOGLE_MAPS_API_KEY env var'
                        : 'Paste a Google Maps Places API (New) key'
                    }
                  />
                  <span className="field-help">
                    Kept strictly server-side (never sent to browsers). Enables live Google Maps movie theater autocomplete and on-demand cinema addresses &amp; Maps links for all users.
                  </span>
                </div>
              </>
            ) : (
              <p className="field-help" style={{ margin: 0 }}>
                Server integrations: TMDB {settings.hasTmdbConfigured ? 'connected' : 'keyless catalog'} · Google Maps theater lookup {settings.hasGoogleMapsKey ? 'enabled' : 'not configured'} (managed by server admin).
              </p>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>

          <div className="settings-section">
            <h3 className="settings-heading">Import from Letterboxd</h3>
            <p className="field-help" style={{ margin: 0 }}>
              Upload a Letterboxd <code>diary.csv</code> or <code>watched.csv</code> export to bring your watch history and ratings straight into Celluloid, sorted by watched year.
            </p>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={skipImportDuplicates}
                onChange={(e) => setSkipImportDuplicates(e.target.checked)}
              />
              Skip duplicate films already in my archive (keeps entries marked as Rewatch)
            </label>
            <div>
              <label className="btn" style={{ display: 'inline-flex' }}>
                <Upload size={14} />
                {importing ? 'Importing...' : 'Choose Letterboxd CSV'}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  disabled={importing}
                  onChange={handleLetterboxdImport}
                />
              </label>
            </div>
          </div>

          <div className="settings-section">
            <h3 className="settings-heading">Archive Maintenance</h3>
            <p className="field-help" style={{ margin: 0 }}>
              Backfill posters, backdrops, directors, runtimes, and genres for imported films using{' '}
              {settings.hasTmdbConfigured ? 'TMDB' : 'the built-in catalog'}, or clean up accidental duplicate entries while keeping all Rewatches intact.
            </p>

            {/* 1. Poster & Metadata Scanner */}
            <div className="maintenance-card">
              <div className="maintenance-card-head">
                <div>
                  <div className="maintenance-card-title">Scan &amp; Update Posters &amp; Metadata</div>
                  <div className="field-help" style={{ margin: '2px 0 0' }}>
                    {missingMetadataCount > 0
                      ? `${missingMetadataCount} film${missingMetadataCount === 1 ? '' : 's'} currently missing posters or full metadata.`
                      : 'All logged films have posters and metadata.'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={enriching || logs.length === 0 || missingMetadataCount === 0}
                  onClick={() => handleEnrichMetadata(false)}
                >
                  {enriching ? <Loader2 size={14} /> : <Sparkles size={14} />}
                  {enriching
                    ? 'Scanning & Updating...'
                    : `Scan & Update Missing (${missingMetadataCount})`}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={enriching || logs.length === 0}
                  onClick={() => handleEnrichMetadata(true)}
                >
                  <RefreshCw size={13} />
                  Refresh All ({logs.length})
                </button>
              </div>
              {enrichSummary && <div className="status-note">{enrichSummary}</div>}
            </div>

            {/* 2. Duplicate Cleaner (Preserves Rewatches) */}
            <div className="maintenance-card">
              <div className="maintenance-card-head">
                <div>
                  <div className="maintenance-card-title">Remove Duplicate Entries (Non-Rewatches)</div>
                  <div className="field-help" style={{ margin: '2px 0 0' }}>
                    Finds repeated entries for the same film that are not marked as Rewatch. Keeps the richest entry and merges any missing review, rating, or ticket stub.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  disabled={scanningDups || removingDups || logs.length < 2}
                  onClick={handleScanDuplicates}
                >
                  {scanningDups ? <Loader2 size={14} /> : <CopyX size={14} />}
                  {scanningDups ? 'Scanning...' : 'Scan for Duplicates'}
                </button>
                {dupResult && dupResult.duplicateCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={removingDups}
                    onClick={handleRemoveDuplicates}
                  >
                    {removingDups ? <Loader2 size={14} /> : <Trash2 size={14} />}
                    {removingDups
                      ? 'Removing...'
                      : `Remove ${dupResult.duplicateCount} Duplicate${dupResult.duplicateCount === 1 ? '' : 's'}`}
                  </button>
                )}
              </div>

              {dupResult && dupResult.duplicateCount > 0 && (
                <div className="dup-preview-list">
                  {dupResult.groups.slice(0, 12).map((g) => (
                    <div key={g.key} className="dup-preview-row">
                      <div className="dup-preview-title">
                        <span>{g.title}</span>
                        {g.releaseYear > 0 && (
                          <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                            {' '}
                            ({g.releaseYear})
                          </span>
                        )}
                      </div>
                      <div className="dup-preview-meta mono">
                        Keep: {g.keep.watchedDate}
                        {g.keep.rating > 0 ? ` · ★${formatRatingNumber(g.keep.rating)}` : ''}
                        {' · '}Remove {g.duplicates.length} duplicate{g.duplicates.length === 1 ? '' : 's'} (
                        {g.duplicates.map((d) => d.watchedDate).join(', ')})
                      </div>
                    </div>
                  ))}
                  {dupResult.groups.length > 12 && (
                    <div className="field-help" style={{ margin: 0 }}>
                      + {dupResult.groups.length - 12} more duplicate group
                      {dupResult.groups.length - 12 === 1 ? '' : 's'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="settings-section">
            <h3 className="settings-heading">Export Your Archive</h3>
            <p className="field-help" style={{ margin: 0 }}>
              Download a full backup of your {logs.length} logged film{logs.length === 1 ? '' : 's'} anytime.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                disabled={logs.length === 0}
                onClick={() =>
                  triggerFileDownload(
                    exportLogsToCsv(logs),
                    `celluloid-archive-${new Date().toISOString().slice(0, 10)}.csv`,
                    'text/csv;charset=utf-8'
                  )
                }
              >
                <Download size={14} />
                Export CSV
              </button>
              <button
                type="button"
                className="btn"
                disabled={logs.length === 0}
                onClick={() =>
                  triggerFileDownload(
                    JSON.stringify(logs, null, 2),
                    `celluloid-archive-${new Date().toISOString().slice(0, 10)}.json`,
                    'application/json'
                  )
                }
              >
                <Download size={14} />
                Export JSON
              </button>
            </div>
          </div>

          {statusMsg && <div className="status-note">{statusMsg}</div>}
          {errorMsg && <div className="error-note">{errorMsg}</div>}
        </div>
      </div>
    </div>
  );
}
