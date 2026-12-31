export type ProviderName = "musicbrainz" | "spotify";
export type ProviderStatus = "ok" | "error" | "skipped";

export interface ReleaseSummary {
  title: string;
  date?: string;
  country?: string;
}

export interface RecordingResult {
  id: string;
  title: string;
  artists: string[];
  isrcs: string[];
  releases: ReleaseSummary[];
  releaseCount?: number;
  firstReleaseDate?: string;
  disambiguation?: string;
  lengthMs?: number;
  score?: number;
  artworkUrl?: string;
  spotifyArtistId?: string;
  spotifyUrl?: string;
  previewUrl?: string;
  source: ProviderName | "both";
  sourceUrl?: string;
}

export interface TrackSuggestion {
  name: string;
  artist: string;
  listeners?: number;
  artworkUrl?: string;
}

export interface SavedTrack extends TrackSuggestion {
  id: string;
  isrcs: string[];
}

export interface SearchResponse {
  recordings: RecordingResult[];
  providers: Record<ProviderName, ProviderStatus>;
  spotifyConfigured: boolean;
  fallbackUsed?: boolean;
  query: string;
  notice?: string;
}

export interface SuggestionResponse {
  suggestions: TrackSuggestion[];
  configured: boolean;
}

export interface GenreOption {
  name: string;
  artworkUrl?: string;
}

export interface GenreListResponse {
  genres: GenreOption[];
  configured: boolean;
}

export interface GenreTracksResponse {
  recordings: RecordingResult[];
  genre: string;
  configured: boolean;
}

export interface ArtworkResponse {
  artworkUrl: string | null;
  configured: boolean;
}

export interface PreviewResponse {
  previewUrl: string | null;
  source?: "deezer" | "itunes" | "spotify";
}

export interface ApiErrorResponse {
  error: string;
}
