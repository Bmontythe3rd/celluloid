import { useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import type { MovieLog, MovieLogDraft, UserSettings } from '../types';
import { exportLogsToCsv, parseLetterboxdCsv, triggerFileDownload } from '../utils/format';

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
  onImportDrafts: (drafts: MovieLogDraft[]) => Promise<number>;
}

export function SettingsModal({
  settings,
  isAdmin,
  logs,
  onClose,
  onSaveSettings,
  onImportDrafts,
}: SettingsModalProps) {
  const [annualGoal, setAnnualGoal] = useState(settings.annualGoal);
  const [tmdbApiKey, setTmdbApiKey] = useState(settings.tmdbApiKey);
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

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
      const imported = await onImportDrafts(drafts);
      setStatusMsg(`Imported ${imported} film${imported === 1 ? '' : 's'} into your Celluloid archive.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="settings-modal-title" className="modal-title">
            Archive Settings & Data
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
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
