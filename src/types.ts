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
  ticketStubUrl: string;
  rewatch: boolean;
  liked: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MovieLogDraft = Omit<MovieLog, 'id' | 'createdAt' | 'updatedAt'>;

export interface UserSettings {
  annualGoal: number;
  tmdbApiKey: string;
  hasTmdbConfigured: boolean;
  hasServerTmdbKey: boolean;
  hasGoogleMapsKey: boolean;
  hasSavedGoogleMapsKey: boolean;
  hasServerGoogleMapsKey: boolean;
  allowSelfRegistration: boolean;
}

export type UserRole = 'admin' | 'member';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  role: UserRole;
  annualGoal: number;
  totpEnabled: boolean;
  recoveryCodesRemaining: number;
  passkeyCount: number;
  securityKeyCount: number;
  has2fa: boolean;
  disabled: boolean;
  logCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthStatus {
  needsSetup: boolean;
  orphanLogCount: number;
  allowSelfRegistration: boolean;
  authenticated: boolean;
  user: AuthUser | null;
}

export interface PasskeyInfo {
  id: string;
  name: string;
  keyType: 'passkey' | 'security_key';
  deviceType: string;
  backedUp: boolean;
  transports: string[];
  createdAt: string;
  lastUsedAt: string;
}

export interface SessionInfo {
  id: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

export interface LoginResponse {
  requires2fa?: boolean;
  challengeId?: string;
  methods?: {
    totp: boolean;
    webauthn: boolean;
  };
  user?: AuthUser | { username: string; displayName: string };
  token?: string;
  usedRecoveryCode?: boolean;
}

export interface TotpSetupData {
  qrDataUrl: string;
  manualSecret: string;
  otpauthUri: string;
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

export type ViewMode = 'grid' | 'journal' | 'scrapbook';
export type SortMode = 'watched-desc' | 'watched-asc' | 'rating-desc' | 'release-desc' | 'title-asc';

export interface EnrichLogsResult {
  scanned: number;
  updated: number;
  unchanged: number;
  failed: number;
  source: 'tmdb' | 'catalog';
  failures: Array<{ id: string; title: string; reason: string }>;
  logs: MovieLog[];
}

export interface DuplicateGroup {
  key: string;
  title: string;
  releaseYear: number;
  keep: MovieLog;
  duplicates: MovieLog[];
}

export interface DuplicateScanResult {
  groupCount: number;
  duplicateCount: number;
  groups: DuplicateGroup[];
}

export interface RemoveDuplicatesResult {
  removed: number;
  groupsCleaned: number;
  logs: MovieLog[];
}
