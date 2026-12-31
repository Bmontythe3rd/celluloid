import { Star } from 'lucide-react';

interface StarDisplayProps {
  rating: number;
  size?: number;
}

export function StarDisplay({ rating, size = 13 }: StarDisplayProps) {
  if (!rating || rating <= 0) {
    return <span className="rating-unrated">Unrated</span>;
  }

  return (
    <span className="star-display" aria-label={`Rated ${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((index) => {
        const fill = rating >= index ? 'full' : rating >= index - 0.5 ? 'half' : 'empty';
        return (
          <span key={index} className={`star-glyph star-glyph--${fill}`}>
            <Star size={size} strokeWidth={1.6} />
          </span>
        );
      })}
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (next: number) => void;
}

const STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export function StarRatingInput({ value, onChange }: StarInputProps) {
  return (
    <div className="star-input-wrap">
      <div className="star-input-track" role="radiogroup" aria-label="Movie rating">
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const halfVal = starIndex - 0.5;
          const fullVal = starIndex;
          const fill = value >= fullVal ? 'full' : value >= halfVal ? 'half' : 'empty';
          return (
            <div key={starIndex} className="star-input-cell">
              <span className={`star-glyph star-glyph--${fill}`}>
                <Star size={24} strokeWidth={1.6} />
              </span>
              <button
                type="button"
                className="star-hit star-hit--left"
                aria-label={`Rate ${halfVal} stars`}
                onClick={() => onChange(value === halfVal ? 0 : halfVal)}
              />
              <button
                type="button"
                className="star-hit star-hit--right"
                aria-label={`Rate ${fullVal} stars`}
                onClick={() => onChange(value === fullVal ? 0 : fullVal)}
              />
            </div>
          );
        })}
      </div>
      <div className="star-input-meta">
        <span className="mono">{value > 0 ? `${value.toFixed(1)} / 5.0` : 'No rating'}</span>
        {value > 0 && (
          <button
            type="button"
            className="text-btn"
            onClick={() => onChange(0)}
          >
            Clear
          </button>
        )}
      </div>
      <div className="sr-only">
        {STEPS.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    </div>
  );
}
