import { useState } from 'react';
import { Calendar, Clock, Heart, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import type { MovieLog } from '../types';
import { formatLongDate, formatRatingNumber, formatRuntime } from '../utils/format';
import { StarDisplay } from './StarRating';

interface FilmDetailModalProps {
  log: MovieLog;
  onClose: () => void;
  onEdit: (log: MovieLog) => void;
  onDelete: (log: MovieLog) => Promise<void>;
}

export function FilmDetailModal({ log, onClose, onEdit, onDelete }: FilmDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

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
      <div className="modal-panel">
        <div className="modal-header">
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {log.watchedYear} ARCHIVE
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close detail view"
          >
            <X size={18} />
          </button>
        </div>

        <div className="detail-hero">
          <div className="detail-poster">
            {log.posterUrl && !imgFailed ? (
              <img
                src={log.posterUrl}
                alt={`${log.title} poster`}
                onError={() => setImgFailed(true)}
              />
            ) : (
              <span
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 20,
                  color: 'var(--text-secondary)',
                }}
              >
                {log.title}
              </span>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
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

            <div className="detail-meta-row" style={{ marginTop: 14, alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={13} />
                Watched {formatLongDate(log.watchedDate)}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <StarDisplay rating={log.rating} size={14} />
                {log.rating > 0 && (
                  <span className="mono" style={{ color: 'var(--accent)', fontSize: 12 }}>
                    {formatRatingNumber(log.rating)}
                  </span>
                )}
              </span>
              {log.liked && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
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
                    gap: 4,
                    color: 'var(--accent)',
                  }}
                >
                  <RotateCcw size={13} />
                  Rewatch
                </span>
              )}
            </div>

            {(log.genres.length > 0 || log.tags.length > 0) && (
              <div className="journal-tags" style={{ marginTop: 14 }}>
                {log.genres.map((g) => (
                  <span key={`g-${g}`} className="tag-pill">
                    {g}
                  </span>
                ))}
                {log.tags.map((t) => (
                  <span key={`t-${t}`} className="tag-pill" style={{ color: 'var(--accent)' }}>
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-body">
          {log.review ? (
            <p className="detail-review">{log.review}</p>
          ) : (
            <p className="field-help" style={{ margin: 0 }}>
              No review written for this viewing yet.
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
            className="btn"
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
    </div>
  );
}
