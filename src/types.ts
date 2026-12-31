export interface MovieLog {
  id: string;
  ownerId: string;
  title: string;
  releaseYear: number;
  watchedDate: string; // YYYY-MM-DD
  watchedYear: number;
  rating: number; // 0 (unrated) to 5 in 0.5 increments
  review: string;
  director: string;
  posterUrl: string;
  backdropUrl: string;
  runtimeMinutes: number;
  genres: string[];
  tags: string[];
  tmdbId: number;
  rewatch: boolean;
  liked: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MovieLogDraft = Omit<MovieLog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface UserPreference {
  ownerId: string;
  annualGoal: number;
  tmdbApiKey: string;
  updatedAt: string;
}

export interface SearchMovieResult {
  source: 'tmdb' | 'catalog';
  tmdbId: number;
  externalId: string;
  title: string;
  releaseYear: number;
  director: string;
  posterUrl: string;
  backdropUrl: string;
  runtimeMinutes: number;
  genres: string[];
  overview: string;
}

export type ViewMode = 'grid' | 'journal';
export type SortMode = 'watched-desc' | 'watched-asc' | 'rating-desc' | 'release-desc' | 'title-asc';
