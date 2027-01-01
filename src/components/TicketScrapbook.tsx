import { useState } from 'react';
import {
  Calendar,
  Camera,
  Heart,
  MapPin,
  Maximize2,
  Plus,
  Ticket,
  X,
} from 'lucide-react';
import type { MovieLog } from '../types';
import { formatLongDate, formatRatingNumber, formatShortDate } from '../utils/format';
import { StarDisplay } from './StarRating';

interface TicketScrapbookProps {
  logs: MovieLog[];
  selectedYear: number | 'all';
  onSelectLog: (log: MovieLog) => void;
  onEditLog: (log: MovieLog) => void;
  onLogNew: () => void;
}

export function TicketScrapbook({
  logs,
  selectedYear,
  onSelectLog,
  onEditLog,
  onLogNew,
}: TicketScrapbookProps) {
  const [lightboxLog, setLightboxLog] = useState<MovieLog | null>(null);

  const stubLogs = logs.filter((l) => Boolean(l.ticketStubUrl));
  const theaterWithoutStub = logs
    .filter((l) => !l.ticketStubUrl && l.venue === 'theater')
    .slice(0, 6);
  const recentWithoutStub =
    theaterWithoutStub.length > 0
      ? theaterWithoutStub
      : logs.filter((l) => !l.ticketStubUrl).slice(0, 6);

  const uniqueTheaters = new Set(
    stubLogs.map((l) => l.theaterName.trim().toLowerCase()).filter(Boolean)
  ).size;

  return (
    <div className="scrapbook-wrap">
      <div className="scrapbook-header">
        <div>
          <div className="scrapbook-kicker mono">
            <Ticket size={12} />
            {selectedYear === 'all' ? 'ALL-TIME ARCHIVE' : `${selectedYear} ARCHIVE`} · TICKET STUB SCRAPBOOK
          </div>
          <h3 className="scrapbook-title">
            {stubLogs.length} {stubLogs.length === 1 ? 'Ticket Stub' : 'Ticket Stubs'} Collected
            {uniqueTheaters > 0
              ? ` across ${uniqueTheaters} ${uniqueTheaters === 1 ? 'Theater' : 'Theaters'}`
              : ''}
          </h3>
        </div>
        <button type="button" className="btn btn-primary" onClick={onLogNew}>
          <Camera size={14} />
          Scan New Stub
        </button>
      </div>

      {stubLogs.length === 0 ? (
        <div className="empty-state scrapbook-empty">
          <div className="scrapbook-empty-icon" aria-hidden="true">
            <Ticket size={28} strokeWidth={1.5} />
          </div>
          <h3 className="empty-title">
            {selectedYear === 'all'
              ? 'Your Ticket Stub Scrapbook is empty'
              : `No ticket stubs scanned in ${selectedYear}`}
          </h3>
          <p className="empty-copy">
            Snap a photo or upload paper and digital cinema stubs when logging a film. Every stub
            is preserved in your personal archival gallery.
          </p>
          <button type="button" className="btn btn-primary" onClick={onLogNew}>
            <Plus size={15} />
            Log a Film &amp; Scan Stub
          </button>
        </div>
      ) : (
        <div className="scrapbook-grid">
          {stubLogs.map((log, idx) => (
            <article key={log.id} className="scrapbook-ticket">
              <div className="scrapbook-stub-stage">
                <span className="scrapbook-serial mono">
                  NO. {String(stubLogs.length - idx).padStart(3, '0')}
                </span>
                <button
                  type="button"
                  className="scrapbook-zoom-btn"
                  onClick={() => setLightboxLog(log)}
                  aria-label={`Inspect ${log.title} ticket stub full size`}
                  title="Inspect full size"
                >
                  <Maximize2 size={13} />
                </button>
                <button
                  type="button"
                  className="scrapbook-stub-btn"
                  onClick={() => setLightboxLog(log)}
                  aria-label={`View ${log.title} ticket stub`}
                >
                  <img
                    src={log.ticketStubUrl}
                    alt={`${log.title} ticket stub`}
                    loading="lazy"
                    className="scrapbook-stub-img"
                  />
                </button>
              </div>

              <div className="scrapbook-perf" aria-hidden="true">
                <span className="scrapbook-notch scrapbook-notch--left" />
                <span className="scrapbook-perf-line" />
                <span className="scrapbook-notch scrapbook-notch--right" />
              </div>

              <div
                className="scrapbook-meta"
                role="button"
                tabIndex={0}
                onClick={() => onSelectLog(log)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectLog(log);
                  }
                }}
              >
                <div className="scrapbook-meta-top">
                  {log.posterUrl && (
                    <img
                      src={log.posterUrl}
                      alt=""
                      loading="lazy"
                      className="scrapbook-mini-poster"
                    />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h4 className="scrapbook-film-title">
                      {log.title}
                      {log.releaseYear > 0 && (
                        <span className="scrapbook-film-year mono"> {log.releaseYear}</span>
                      )}
                    </h4>
                    <div className="scrapbook-film-sub">
                      <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={11} />
                        {formatShortDate(log.watchedDate)}, {log.watchedYear}
                      </span>
                      {log.theaterName && (
                        <span
                          className="scrapbook-theater-pill"
                          title={log.theaterName}
                        >
                          <MapPin size={11} />
                          {log.theaterName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="scrapbook-meta-bottom">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <StarDisplay rating={log.rating} size={12} />
                    {log.rating > 0 && (
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text)' }}>
                        {formatRatingNumber(log.rating)}
                      </span>
                    )}
                    {log.liked && (
                      <Heart size={12} fill="var(--crimson)" color="var(--crimson)" />
                    )}
                  </div>
                  <span className="scrapbook-open-hint mono">OPEN LOG →</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {recentWithoutStub.length > 0 && (
        <section className="scrapbook-backfill">
          <div className="scrapbook-backfill-header">
            <span className="field-label" style={{ margin: 0 }}>
              {theaterWithoutStub.length > 0
                ? 'Theater Screenings Missing a Stub'
                : 'Attach a Stub to a Logged Film'}
            </span>
            <span className="field-help" style={{ margin: 0 }}>
              Click any entry to snap or upload its ticket stub
            </span>
          </div>
          <div className="scrapbook-backfill-row">
            {recentWithoutStub.map((log) => (
              <button
                key={log.id}
                type="button"
                className="scrapbook-backfill-chip"
                onClick={() => onEditLog(log)}
              >
                <Camera size={12} />
                <span className="scrapbook-backfill-title">{log.title}</span>
                <span className="mono" style={{ color: 'var(--muted)', fontSize: 11 }}>
                  {formatShortDate(log.watchedDate)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {lightboxLog && lightboxLog.ticketStubUrl && (
        <div
          className="ticket-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Ticket stub full view"
          onClick={() => setLightboxLog(null)}
        >
          <button
            type="button"
            className="detail-close-float"
            onClick={() => setLightboxLog(null)}
            aria-label="Close ticket stub preview"
          >
            <X size={18} />
          </button>
          <div className="ticket-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxLog.ticketStubUrl}
              alt={`${lightboxLog.title} ticket stub`}
              className="ticket-lightbox-img"
            />
            <div className="ticket-lightbox-caption">
              <div>
                <div className="ticket-lightbox-title">{lightboxLog.title}</div>
                <div className="mono" style={{ color: 'var(--silver)', fontSize: 12, marginTop: 2 }}>
                  {formatLongDate(lightboxLog.watchedDate)}
                  {lightboxLog.theaterName ? ` · ${lightboxLog.theaterName}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const chosen = lightboxLog;
                  setLightboxLog(null);
                  onSelectLog(chosen);
                }}
              >
                View Film Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
