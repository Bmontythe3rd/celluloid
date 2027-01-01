export type WatchVenue = '' | 'theater' | 'home';

export interface MovieLog {
  id: string;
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
  venue: WatchVenue;
  theaterName: string;
  theaterPlaceId: string;
  rewatch: boolean;
  liked: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MovieLogDraft = Omit<MovieLog, 'id' | 'createdAt' | 'updatedAt'>;

export interface UserSettings {
  annualGoal: number;
  tmdbApiKey: string;
  hasServerTmdbKey: boolean;
  hasGoogleMapsKey: boolean;
  hasSavedGoogleMapsKey: boolean;
  hasServerGoogleMapsKey: boolean;
}

export interface TheaterSuggestion {
  placeId: string;
  name: string;
  secondaryText: string;
  fullText: string;
}

export interface TheaterDetails {
  placeId: string;
  name: string;
  formattedAddress: string;
  mapsUrl: string;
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
