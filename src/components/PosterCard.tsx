import { useState } from 'react';
import { Heart, RotateCcw } from 'lucide-react';
import type { MovieLog } from '../types';
import { formatShortDate } from '../utils/format';
import { StarDisplay } from './StarRating';

interface PosterCardProps {
  log: MovieLog;
  onSelect: (log: MovieLog) => void;
}

function getFilmTone(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) % 360;
  }
  // Curated warm-charcoal & muted film-stock hues (avoiding purple/violet)
  const palette = [
    'linear-gradient(160deg, #1E1B18 0%, #121110 100%)',
    'linear-gradient(160deg, #1A1F1D 0%, #101312 100%)',
    'linear-gradient(160deg, #211C16 0%, #12100E 100%)',
    'linear-gradient(160deg, #181D22 0%, #0F1215 100%)',
    'linear-gradient(160deg, #221919 0%, #130F0F 100%)',
  ];
  return palette[Math.abs(hash) % palette.length];
}

export function PosterCard({ log, onSelect }: PosterCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(log.posterUrl) && !imgFailed;

  return (
    <button
      type="button"
      className="poster-card"
      onClick={() => onSelect(log)}
      aria-label={`Open ${log.title} logged on ${log.watchedDate}`}
    >
      <div
        className="poster-frame"
        style={!showImage ? { background: getFilmTone(log.title) } : undefined}
      >
        {showImage ? (
          <img
            src={log.posterUrl}
            alt={`${log.title} poster`}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="poster-typographic">
            <span className="poster-typographic-year mono">
              {log.releaseYear > 0 ? log.releaseYear : 'FILM'}
            </span>
            <span className="poster-typographic-title">{log.title}</span>
            {log.director && (
              <span className="poster-typographic-director">{log.director}</span>
            )}
          </div>
        )}

        <div className="poster-badges">
          {log.rewatch && (
            <span className="poster-pill" title="Rewatch">
              <RotateCcw size={11} />
            </span>
          )}
          {log.liked && (
            <span className="poster-pill poster-pill--liked" title="Favorite">
              <Heart size={11} fill="currentColor" />
            </span>
          )}
        </div>

        <div className="poster-overlay">
          <div className="poster-overlay-row">
            <StarDisplay rating={log.rating} size={12} />
            <span className="poster-date mono">{formatShortDate(log.watchedDate)}</span>
          </div>
        </div>
      </div>

      <div className="poster-meta">
        <div className="poster-title" title={log.title}>
          {log.title}
        </div>
        <div className="poster-sub">
          <span className="mono">{log.releaseYear > 0 ? log.releaseYear : '—'}</span>
          {log.director && <span className="poster-director">{log.director}</span>}
        </div>
      </div>
    </button>
  );
}
