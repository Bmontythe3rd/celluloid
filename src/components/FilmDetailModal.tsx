import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  ExternalLink,
  Heart,
  Home,
  Loader2,
  MapPin,
  Maximize2,
  Pencil,
  RotateCcw,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import type { MovieLog, TheaterDetails } from '../types';
import { fetchTheaterDetails } from '../services/movieService';
import { formatLongDate, formatRatingNumber, formatRuntime } from '../utils/format';
import { StarDisplay } from './StarRating';

interface FilmDetailModalProps {
  log: MovieLog;
  hasGoogleMapsConfigured: boolean;
  onClose: () => void;
  onEdit: (log: MovieLog) => void;
  onDelete: (log: MovieLog) => Promise<void>;
}

export function FilmDetailModal({
  log,
  hasGoogleMapsConfigured,
  onClose,
  onEdit,
  onDelete,
}: FilmDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [ticketLightbox, setTicketLightbox] = useState(false);
  const [theaterDetails, setTheaterDetails] = useState<TheaterDetails | null>(null);
  const [loadingTheater, setLoadingTheater] = useState(false);
  const [theaterError, setTheaterError] = useState('');

  const hasBackdrop = Boolean(log.backdropUrl) && !backdropFailed;

  useEffect(() => {
    setTheaterDetails(null);
    setTheaterError('');

    if (log.venue !== 'theater' || !log.theaterPlaceId || !hasGoogleMapsConfigured) {
      setLoadingTheater(false);
      return;
    }

    const controller = new AbortController();
    setLoadingTheater(true);
    fetchTheaterDetails(log.theaterPlaceId, undefined, controller.signal)
      .then((details) => {
        setTheaterDetails(details);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setTheaterError(
            err instanceof Error ? err.message : 'Could not load live theater details from Google Maps.'
          );
        }
      })
      .finally(() => {
        setLoadingTheater(false);
      });

    return () => controller.abort();
  }, [hasGoogleMapsConfigured, log.theaterPlaceId, log.venue]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete(log);
      onClose();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        {/* Full-bleed TMDB Backdrop Hero */}
        <div
          className={`detail-backdrop-stage ${hasBackdrop ? '' : 'detail-backdrop-stage--no-img'}`}
        >
          {hasBackdrop && (
            <img
              src={log.backdropUrl}
              alt=""
              className="detail-backdrop-img"
              onError={() => setBackdropFailed(true)}
            />
          )}
          <div className="detail-backdrop-gradient" />

          <span className="detail-archive-pill mono">{log.watchedYear} ARCHIVE</span>

          <button
            type="button"
            className="detail-close-float"
            onClick={onClose}
            aria-label="Close detail view"
          >
            <X size={17} />
          </button>
        </div>

        {/* Floating Poster + Title Block */}
        <div
          className={`detail-content-header ${
            hasBackdrop ? '' : 'detail-content-header--compact'
          }`}
        >
          <div className="detail-poster">
            {log.posterUrl && !posterFailed ? (
              <img
                src={log.posterUrl}
                alt={`${log.title} poster`}
                onError={() => setPosterFailed(true)}
              />
            ) : (
              <span
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 22,
                  color: 'var(--text-secondary)',
                }}
              >
                {log.title}
              </span>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0, paddingBottom: 4 }}>
            <h2 id="detail-modal-title" className="detail-title">
              {log.title}
            </h2>
            <div className="detail-meta-row">
              {log.releaseYear > 0 && <span className="mono">{log.releaseYear}</span>}
              {log.director && <span>Directed by {log.director}</span>}
              {log.runtimeMinutes > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} />
                  {formatRuntime(log.runtimeMinutes)}
                </span>
              )}
            </div>

            {log.genres.length > 0 && (
              <div className="journal-tags" style={{ marginTop: 12 }}>
                {log.genres.map((g) => (
                  <span key={`g-${g}`} className="tag-pill">
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Watch Stamp Strip */}
        <div className="detail-stamp-bar">
          <div className="detail-stamp-group">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={13} />
              Watched {formatLongDate(log.watchedDate)}
            </span>
            {log.venue === 'theater' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text)' }}>
                <Ticket size={13} />
                {log.theaterName ? `Movie Theater · ${log.theaterName}` : 'Movie Theater'}
              </span>
            )}
            {log.venue === 'home' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--silver)' }}>
                <Home size={13} />
                At Home
              </span>
            )}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <StarDisplay rating={log.rating} size={14} />
              {log.rating > 0 && (
                <span className="mono" style={{ color: 'var(--text)', fontSize: 12.5 }}>
                  {formatRatingNumber(log.rating)}
                </span>
              )}
            </span>
            {log.liked && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: 'var(--crimson)',
                }}
              >
                <Heart size={13} fill="currentColor" />
                Favorite
              </span>
            )}
            {log.rewatch && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: 'var(--silver)',
                }}
              >
                <RotateCcw size={13} />
                Rewatch
              </span>
            )}
          </div>

          {log.tags.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {log.tags.map((t) => (
                <span key={`t-${t}`} className="tag-pill tag-pill--tag">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Live Google Maps Theater Details (fetched on demand from Place ID) */}
        {log.venue === 'theater' && (log.theaterPlaceId || log.theaterName) && (
          <div className="detail-theater-bar">
            <div className="detail-theater-main">
              <MapPin size={14} style={{ flexShrink: 0, marginTop: 2, color: 'var(--silver)' }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="detail-theater-name">
                  {theaterDetails?.name || log.theaterName || 'Movie Theater'}
                </div>
                {loadingTheater && (
                  <div className="detail-theater-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Loader2 size={12} />
                    Loading live theater address from Google Maps...
                  </div>
                )}
                {!loadingTheater && theaterDetails?.formattedAddress && (
                  <div className="detail-theater-sub">{theaterDetails.formattedAddress}</div>
                )}
                {!loadingTheater && theaterError && (
                  <div className="error-note" role="alert" style={{ marginTop: 4 }}>
                    {theaterError}
                  </div>
                )}
              </div>
            </div>

            {theaterDetails?.mapsUrl && (
              <a
                href={theaterDetails.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{ flexShrink: 0 }}
              >
                <ExternalLink size={13} />
                View on Google Maps
              </a>
            )}
          </div>
        )}

        {/* Attached Ticket Stub (Scrapbook Artifact) */}
        {log.ticketStubUrl && (
          <div className="detail-ticket-section">
            <div className="detail-ticket-header">
              <span className="field-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Ticket size={12} />
                Ticket Stub
              </span>
              <button
                type="button"
                className="text-btn"
                onClick={() => setTicketLightbox(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Maximize2 size={11} />
                Inspect Full Size
              </button>
            </div>
            <button
              type="button"
              className="detail-ticket-frame"
              onClick={() => setTicketLightbox(true)}
              aria-label="Inspect ticket stub full size"
            >
              <img
                src={log.ticketStubUrl}
                alt={`${log.title} ticket stub`}
                className="detail-ticket-img"
              />
            </button>
          </div>
        )}

        {/* Editorial Review Reading Area */}
        <div className="detail-review-section">
          {log.review ? (
            <p className="detail-review">{log.review}</p>
          ) : (
            <p className="field-help" style={{ margin: 0 }}>
              No review written for this viewing yet. Click Edit Entry to add your thoughts.
            </p>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div>
            {confirmDelete ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={deleting}
                  onClick={handleDelete}
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} />
                Delete
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose();
              onEdit(log);
            }}
          >
            <Pencil size={14} />
            Edit Entry
          </button>
        </div>
      </div>

      {ticketLightbox && log.ticketStubUrl && (
        <div
          className="ticket-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Ticket stub full view"
          onClick={() => setTicketLightbox(false)}
        >
          <button
            type="button"
            className="detail-close-float"
            onClick={() => setTicketLightbox(false)}
            aria-label="Close ticket stub preview"
          >
            <X size={18} />
          </button>
          <div className="ticket-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <img
              src={log.ticketStubUrl}
              alt={`${log.title} ticket stub`}
              className="ticket-lightbox-img"
            />
            <div className="ticket-lightbox-caption">
              <span className="ticket-lightbox-title">{log.title}</span>
              <span className="mono" style={{ color: 'var(--silver)', fontSize: 12 }}>
                {formatLongDate(log.watchedDate)}
                {log.theaterName ? ` · ${log.theaterName}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
