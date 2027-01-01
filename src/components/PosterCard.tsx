import { useState } from 'react';
import { Heart, Home, RotateCcw, Ticket } from 'lucide-react';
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
  const palette = [
    'linear-gradient(160deg, #1a1a1f 0%, #0d0d10 100%)',
    'linear-gradient(160deg, #181a1d 0%, #0c0d0f 100%)',
    'linear-gradient(160deg, #1d1c1b 0%, #0e0d0d 100%)',
    'linear-gradient(160deg, #16181c 0%, #0b0c0e 100%)',
    'linear-gradient(160deg, #1c1a1c 0%, #0e0d0e 100%)',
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

        {/* Resting minimal rating + flags strip */}
        <div className="poster-resting-bar">
          <StarDisplay rating={log.rating} size={11.5} />
          <span className="poster-flags">
            {log.venue === 'theater' && (
              <span title={log.theaterName ? `Movie Theater: ${log.theaterName}` : 'Movie Theater'}>
                <Ticket size={11} aria-label={log.theaterName || 'Movie Theater'} />
              </span>
            )}
            {log.venue === 'home' && <Home size={11} aria-label="At Home" />}
            {log.rewatch && <RotateCcw size={11} />}
            {log.liked && <Heart size={11} className="poster-flag-liked" fill="currentColor" />}
          </span>
        </div>

        {/* Rich hover reveal veil */}
        <div className="poster-hover-veil">
          {log.review && <p className="poster-hover-review">“{log.review}”</p>}
          {log.venue === 'theater' && log.theaterName && (
            <div className="poster-hover-theater">{log.theaterName}</div>
          )}
          <div className="poster-hover-meta">
            <StarDisplay rating={log.rating} size={12} />
            <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {log.venue === 'theater' && <Ticket size={11} />}
              {log.venue === 'home' && <Home size={11} />}
              {formatShortDate(log.watchedDate)}
            </span>
          </div>
        </div>
      </div>

      <div className="poster-meta">
        <div className="poster-title" title={log.title}>
          {log.title}
        </div>
        <div className="poster-sub">
          <div className="poster-sub-left">
            <span className="mono">{log.releaseYear > 0 ? log.releaseYear : '—'}</span>
            {log.director && <span className="poster-director">· {log.director}</span>}
          </div>
          <span className="mono" style={{ flexShrink: 0 }}>
            {formatShortDate(log.watchedDate)}
          </span>
        </div>
      </div>
    </button>
  );
}
