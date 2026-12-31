"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import {
  CloseIcon,
  CoffeeIcon,
  CopyIcon,
  GlobeIcon,
  SearchIcon,
  StarIcon,
  ThemeIcon,
} from "@/components/icons";
import TrackRow from "@/components/track-row";
import { GuideButton } from "@/components/guide-dialog";
import InstallButton from "@/components/install-button";
import FeedbackButton from "@/components/feedback-button";
import HelpfulPrompt from "@/components/helpful-prompt";
import GenreBrowser from "@/components/genre-browser";
import ArtistField from "@/components/artist-field";
import { ChevronDown, LayoutGrid, Pause, Play } from "lucide-react";
import type {
  ApiErrorResponse,
  ArtworkResponse,
  GenreListResponse,
  GenreOption,
  GenreTracksResponse,
  PreviewResponse,
  RecordingResult,
  SearchResponse,
  SavedTrack,
  SuggestionResponse,
  TrackSuggestion,
} from "@/lib/types";

interface SearchParts {
  query: string;
  artist: string;
  track: string;
}

interface PopularResponse {
  tracks: TrackSuggestion[];
  configured: boolean;
}

type Theme = "dark" | "light";

const MAX_RESULTS = 15;
const MAX_ARTWORK_RESULTS = 8;
const MAX_ARTWORK_CACHE_ENTRIES = 100;
const SAVED_TRACKS_STORAGE_KEY = "isrc-finder-saved-tracks";
const SAVED_TRACK_PREVIEW_COUNT = 5;
const MAX_SAVED_TRACKS = 100;
const POPULAR_TRACKS_COUNT = 4;

function PlaceholderArt() {
  return (
    <div className="suggest-art placeholder">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    </div>
  );
}

function formatDate(date: string | undefined): string {
  if (!date) {
    return "";
  }
  return date.length >= 4 ? date.slice(0, 4) : date;
}

function artworkKey(name: string, artist: string): string {
  return JSON.stringify([name.trim().toLowerCase(), artist.trim().toLowerCase()]);
}

function savedTrackKey(name: string, artist: string): string {
  return artworkKey(name, artist);
}

async function writeClipboardText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    try {
      textarea.select();
      return document.execCommand("copy");
    } finally {
      textarea.remove();
      previouslyFocused?.focus();
    }
  } catch {
    return false;
  }
}

function parseSavedTracks(raw: string | null): SavedTrack[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .slice(0, MAX_SAVED_TRACKS)
      .map((item): SavedTrack | null => {
        if (!item || typeof item !== "object") {
          return null;
        }

        const record = item as Record<string, unknown>;
        if (
          typeof record.id !== "string" ||
          typeof record.name !== "string" ||
          typeof record.artist !== "string"
        ) {
          return null;
        }

        return {
          id: record.id,
          name: record.name,
          artist: record.artist,
          artworkUrl: typeof record.artworkUrl === "string" ? record.artworkUrl : undefined,
          isrcs: Array.isArray(record.isrcs)
            ? record.isrcs.filter((isrc): isrc is string => typeof isrc === "string")
            : [],
        };
      })
      .filter((track): track is SavedTrack => Boolean(track));
  } catch {
    return [];
  }
}

function formatPreviewTime(seconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(clamped / 60);
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function previewCacheKeyFor(recording: RecordingResult): string {
  return JSON.stringify([
    recording.isrcs.slice(0, 2),
    recording.title.trim().toLowerCase(),
    (recording.artists[0] ?? "").trim().toLowerCase(),
  ]);
}

type PreviewStatus = "idle" | "loading" | "playing" | "paused" | "unavailable";

function ResultCard({
  recording,
  index,
  artworkUrl,
  copiedIsrc,
  onCopy,
  saved,
  onToggleSave,
  previewStatus,
  previewProgress,
  previewTime,
  previewDuration,
  onTogglePreview,
  onSeekPreview,
}: {
  recording: RecordingResult;
  index: number;
  artworkUrl?: string;
  copiedIsrc: string | null;
  onCopy: (value: string) => void;
  saved: boolean;
  onToggleSave: () => void;
  previewStatus: PreviewStatus;
  previewProgress: number;
  previewTime: number;
  previewDuration: number;
  onTogglePreview: () => void;
  onSeekPreview: (ratio: number) => void;
}) {
  const artist = recording.artists.join(", ") || "Unknown artist";
  const spotifyUrl =
    recording.spotifyUrl ??
    `https://open.spotify.com/search/${encodeURIComponent(
      recording.isrcs[0] ? `isrc:${recording.isrcs[0]}` : `${recording.title} ${artist}`,
    )}`;
  const [artistArtwork, setArtistArtwork] = useState<{ id: string; url: string } | null>(null);
  const artistId = recording.spotifyArtistId;

  useEffect(() => {
    if (!artistId) return;
    const controller = new AbortController();
    void fetch(`/api/artist-artwork?artistId=${encodeURIComponent(artistId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (typeof data.artworkUrl === "string" && !controller.signal.aborted) {
          setArtistArtwork({ id: artistId, url: data.artworkUrl });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [artistId]);

  const backdropUrl =
    artistArtwork && artistArtwork.id === artistId ? artistArtwork.url : artworkUrl;
  const firstRelease = recording.releases[0];
  const releaseParts: string[] = [];

  if (firstRelease) {
    if (firstRelease.title && firstRelease.title !== recording.title) {
      releaseParts.push(firstRelease.title);
    }
    const date = formatDate(firstRelease.date);
    if (date) {
      releaseParts.push(date);
    }
    if (firstRelease.country) {
      releaseParts.push(firstRelease.country);
    }
  }

  let releaseInfo = releaseParts.join(" · ");
  const totalReleases = recording.releaseCount ?? recording.releases.length;
  if (totalReleases > 1) {
    const extra = totalReleases - 1;
    const releaseCount = `+${extra} more release${extra === 1 ? "" : "s"}`;
    releaseInfo = releaseInfo ? `${releaseInfo} · ${releaseCount}` : releaseCount;
  }

  const matchLabel = typeof recording.score === "number" ? `match ${recording.score}%` : "";
  const artId = `card-art-${index}`;
  const isPlayerOpen =
    previewStatus === "loading" || previewStatus === "playing" || previewStatus === "paused";
  const showArtTime = previewStatus === "playing" || previewStatus === "paused";
  const progressPercent = `${Math.min(100, Math.max(0, previewProgress * 100))}%`;

  return (
    <article className={`card${isPlayerOpen ? " is-playing" : ""}`}>
      {backdropUrl ? (
        <img className="card-backdrop" src={backdropUrl} alt="" loading="lazy" aria-hidden="true" />
      ) : null}
      <div className="card-top">
        <div className="card-left">
          <button
            className={`card-art-btn${previewStatus === "playing" ? " playing" : ""}${showArtTime ? " has-time" : ""}${previewStatus === "unavailable" ? " unavailable" : ""}`}
            type="button"
            disabled={previewStatus === "unavailable"}
            aria-pressed={previewStatus === "playing"}
            aria-busy={previewStatus === "loading" || undefined}
            title={
              previewStatus === "playing"
                ? "Pause preview"
                : previewStatus === "loading"
                  ? "Loading preview…"
                  : previewStatus === "unavailable"
                    ? "No preview available"
                    : "Play preview"
            }
            aria-label={
              previewStatus === "playing"
                ? `Pause preview of ${recording.title}`
                : previewStatus === "loading"
                  ? `Loading preview of ${recording.title}`
                  : previewStatus === "unavailable"
                    ? `No preview available for ${recording.title}`
                    : previewStatus === "paused"
                      ? `Resume preview of ${recording.title}`
                      : `Play preview of ${recording.title}`
            }
            onClick={onTogglePreview}
          >
            {artworkUrl ? (
              <img className="card-art" src={artworkUrl} alt="" loading="lazy" />
            ) : (
              <span className="card-art card-art-fallback" id={artId} aria-hidden="true" />
            )}
            {previewStatus !== "unavailable" ? (
              <span className="card-play-badge" aria-hidden="true">
                {previewStatus === "loading" ? (
                  <span className="spinner preview-spinner" />
                ) : previewStatus === "playing" ? (
                  <Pause size={12} fill="currentColor" stroke="none" />
                ) : (
                  <Play size={12} fill="currentColor" stroke="none" />
                )}
              </span>
            ) : null}
            {showArtTime ? (
              <span className="card-art-time" aria-hidden="true">
                {formatPreviewTime(previewTime)}
              </span>
            ) : null}
          </button>
          <div className="card-info">
            <div className="card-title">{recording.title}</div>
            <div className="card-sub">{artist}</div>
            {releaseInfo ? (
              <div className="card-meta">
                {releaseInfo}
                {matchLabel ? ` · ${matchLabel}` : ""}
              </div>
            ) : matchLabel ? (
              <div className="card-meta">{matchLabel}</div>
            ) : null}
          </div>
        </div>
        <button
          className="save-toggle card-save"
          type="button"
          aria-label={
            saved ? `Remove ${recording.title} from saved tracks` : `Save ${recording.title}`
          }
          aria-pressed={saved}
          title={saved ? "Remove from saved" : "Save track"}
          onClick={onToggleSave}
        >
          <StarIcon saved={saved} />
        </button>
      </div>
      <div className="isrc-row" aria-label={`Actions for ${recording.title}`}>
        {recording.isrcs.map((isrc) => {
          const copied = copiedIsrc === isrc;
          return (
            <button
              className={`isrc-chip${copied ? " copied" : ""}`}
              data-isrc={isrc}
              key={isrc}
              type="button"
              title={copied ? `Copied ${isrc}` : "Copy ISRC"}
              aria-label={copied ? `Copied ISRC ${isrc}` : `Copy ISRC ${isrc}`}
              onClick={() => onCopy(isrc)}
            >
              <CopyIcon copied={copied} />
              {copied ? isrc : "Copy ISRC"}
            </button>
          );
        })}
        <a
          className="isrc-chip spotify-link"
          href={spotifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${recording.title} on Spotify (opens in a new tab)`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm5.5 17.3a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.15a.75.75 0 0 1-.34-1.46c4.58-1.05 8.5-.6 11.67 1.33a.75.75 0 0 1 .25 1.03Zm1.47-3.27a.94.94 0 0 1-1.29.31c-3.23-1.98-8.15-2.55-11.96-1.39a.94.94 0 0 1-.55-1.8c4.35-1.32 9.78-.68 13.49 1.59a.94.94 0 0 1 .31 1.29Zm.13-3.4C15.23 8.33 8.84 8.12 5.14 9.24a1.13 1.13 0 0 1-.65-2.16c4.25-1.29 11.31-1.04 15.76 1.6a1.13 1.13 0 0 1-1.15 1.95Z" />
          </svg>
          Listen on Spotify
        </a>
      </div>
      {recording.isrcs.length === 0 ? (
        <div className="no-isrc">No ISRC registered for this recording</div>
      ) : null}
      {isPlayerOpen ? (
        <div className="card-scrubber-wrap">
          <input
            className="card-scrubber"
            type="range"
            min={0}
            max={1000}
            value={Math.round(previewProgress * 1000)}
            disabled={previewStatus === "loading"}
            style={{ "--progress": progressPercent } as CSSProperties}
            aria-label={`Seek preview of ${recording.title} (${formatPreviewTime(previewTime)} of ${formatPreviewTime(previewDuration)})`}
            onChange={(event) => onSeekPreview(Number(event.target.value) / 1000)}
          />
        </div>
      ) : null}
    </article>
  );
}

export default function IsrcFinder({ feedbackEnabled }: { feedbackEnabled: boolean }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [mainQuery, setMainQuery] = useState("");
  const [artist, setArtist] = useState("");
  const [genreBrowserOpen, setGenreBrowserOpen] = useState(false);
  const [genreOptions, setGenreOptions] = useState<GenreOption[]>([]);
  const [genresLoading, setGenresLoading] = useState(false);
  const [genresLoaded, setGenresLoaded] = useState(false);
  const [genresMessage, setGenresMessage] = useState("");
  const [activeGenre, setActiveGenre] = useState("");
  const [suggestions, setSuggestions] = useState<TrackSuggestion[]>([]);
  const [popularTracks, setPopularTracks] = useState<TrackSuggestion[]>([]);
  const [popularLoading, setPopularLoading] = useState(true);
  const [popularConfigured, setPopularConfigured] = useState(false);
  const [savedTracks, setSavedTracks] = useState<SavedTrack[]>([]);
  const [savedExpanded, setSavedExpanded] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionMessage, setSuggestionMessage] = useState("");
  const [hiddenExpanded, setHiddenExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<RecordingResult[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [spotifyConfigured, setSpotifyConfigured] = useState(false);
  const [copiedIsrc, setCopiedIsrc] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [isChristmas, setIsChristmas] = useState(false);
  const [artworkUrls, setArtworkUrls] = useState<Record<string, string>>({});
  const [pendingSaves, setPendingSaves] = useState<Record<string, boolean>>({});
  const [previewState, setPreviewState] = useState<{
    id: string;
    status: "loading" | "playing" | "paused";
    progress: number;
    currentTime: number;
    duration: number;
  } | null>(null);
  const [unavailablePreviews, setUnavailablePreviews] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const now = new Date();
    setIsChristmas(now.getMonth() === 11 && now.getDate() <= 25);
  }, []);

  const mainFieldRef = useRef<HTMLDivElement>(null);
  const mainQueryRef = useRef<HTMLInputElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const popularAbortRef = useRef<AbortController | null>(null);
  const searchRequestIdRef = useRef(0);
  const suggestionAbortRef = useRef<AbortController | null>(null);
  const suggestionRequestIdRef = useRef(0);
  const suggestionTimerRef = useRef<number | null>(null);
  const artworkAbortRef = useRef(new AbortController());
  const artworkCacheRef = useRef(new Map<string, string>());
  const artworkRequestsRef = useRef(new Map<string, Promise<string | null>>());
  const mountedRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const savedTracksRef = useRef<SavedTrack[]>([]);
  const skipNextSuggestionRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewRequestIdRef = useRef(0);
  const previewCacheRef = useRef(new Map<string, string | null>());
  const activePreviewIdRef = useRef<string | null>(null);

  useEffect(() => {
    let nextTheme: Theme;
    try {
      const saved = window.localStorage.getItem("isrc-finder-theme");
      if (saved === "dark" || saved === "light") {
        nextTheme = saved;
      } else {
        nextTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
    } catch {
      nextTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, []);

  useEffect(() => {
    try {
      const stored = parseSavedTracks(window.localStorage.getItem(SAVED_TRACKS_STORAGE_KEY));
      savedTracksRef.current = stored;
      setSavedTracks(stored);
    } catch {
      // Saved tracks are optional when storage is unavailable.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem("isrc-finder-theme", nextTheme);
    } catch {
      // Storage can be disabled in private browsing; the in-memory theme still works.
    }
  }, [theme]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
    }, 1_400);
  }, []);

  const toggleSavedTrack = useCallback(
    (track: SavedTrack) => {
      const current = savedTracksRef.current;
      const existing = current.some((item) => item.id === track.id);
      const next = existing
        ? current.filter((item) => item.id !== track.id)
        : [track, ...current].slice(0, MAX_SAVED_TRACKS);

      savedTracksRef.current = next;
      setSavedTracks(next);
      try {
        window.localStorage.setItem(SAVED_TRACKS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // The in-memory list still works when storage is unavailable.
      }
      showToast(existing ? `Removed ${track.name}` : `Saved ${track.name}`);
    },
    [showToast],
  );

  const toggleRecordingSaved = useCallback(
    (recording: RecordingResult) => {
      const artist = recording.artists[0] || "Unknown artist";
      toggleSavedTrack({
        id: savedTrackKey(recording.title, artist),
        name: recording.title,
        artist,
        artworkUrl: recording.artworkUrl,
        isrcs: recording.isrcs,
      });
    },
    [toggleSavedTrack],
  );

  const fetchIsrcsForTrack = useCallback(
    async (name: string, artistName: string): Promise<string[]> => {
      try {
        const params = new URLSearchParams({
          artist: artistName,
          track: name,
          limit: "5",
        });
        const response = await fetch(`/api/search?${params.toString()}`, {
          headers: { Accept: "application/json" },
        });
        if (!response.ok) {
          return [];
        }
        const data = (await response.json()) as SearchResponse | ApiErrorResponse;
        if (!response.ok || "error" in data) {
          return [];
        }
        const withIsrc = data.recordings.find((recording) => recording.isrcs.length > 0);
        return withIsrc?.isrcs ?? data.recordings[0]?.isrcs ?? [];
      } catch {
        return [];
      }
    },
    [],
  );

  useEffect(() => {
    if (savedTracks.length <= SAVED_TRACK_PREVIEW_COUNT) {
      setSavedExpanded(false);
    }
  }, [savedTracks.length]);

  const toggleSuggestionSaved = useCallback(
    async (track: TrackSuggestion) => {
      const id = savedTrackKey(track.name, track.artist);
      const existing = savedTracksRef.current.find((item) => item.id === id);
      if (existing) {
        toggleSavedTrack(existing);
        return;
      }
      if (pendingSaves[id]) {
        return;
      }
      setPendingSaves((current) => ({ ...current, [id]: true }));
      try {
        const isrcs = await fetchIsrcsForTrack(track.name, track.artist);
        toggleSavedTrack({
          id,
          name: track.name,
          artist: track.artist,
          artworkUrl: track.artworkUrl,
          isrcs,
        });
        if (isrcs.length === 0) {
          showToast(`Saved ${track.name} (no ISRC found)`);
        }
      } finally {
        setPendingSaves((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
    },
    [fetchIsrcsForTrack, pendingSaves, showToast, toggleSavedTrack],
  );

  const stopPreview = useCallback(() => {
    previewRequestIdRef.current += 1;
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    activePreviewIdRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setPreviewState(null);
  }, []);

  const seekPreview = useCallback((recordingId: string, ratio: number) => {
    const audio = audioRef.current;
    if (activePreviewIdRef.current !== recordingId || !audio) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
    const nextTime = clamped * duration;
    try {
      audio.currentTime = nextTime;
    } catch {
      return;
    }
    setPreviewState((state) =>
      state && state.id === recordingId
        ? { ...state, progress: clamped, currentTime: nextTime, duration }
        : state,
    );
  }, []);

  const togglePreview = useCallback(
    async (recording: RecordingResult) => {
      const id = recording.id;
      const current = audioRef.current;

      if (activePreviewIdRef.current === id && previewState?.id === id) {
        if (previewState.status === "playing") {
          current?.pause();
          setPreviewState((state) => (state && state.id === id ? { ...state, status: "paused" } : state));
          return;
        }
        if (previewState.status === "paused" && current?.src) {
          try {
            await current.play();
            setPreviewState((state) => (state && state.id === id ? { ...state, status: "playing" } : state));
          } catch {
            showToast("Tap Preview again to play");
          }
          return;
        }
        if (previewState.status === "loading") {
          stopPreview();
          return;
        }
      }

      previewRequestIdRef.current += 1;
      const requestId = previewRequestIdRef.current;
      previewAbortRef.current?.abort();
      previewAbortRef.current = null;
      if (current) {
        current.pause();
      }
      activePreviewIdRef.current = id;

      const cacheKey = previewCacheKeyFor(recording);
      let previewUrl: string | null | undefined = recording.previewUrl;
      if (previewUrl === undefined && previewCacheRef.current.has(cacheKey)) {
        previewUrl = previewCacheRef.current.get(cacheKey) ?? null;
      }

      if (previewUrl === null) {
        activePreviewIdRef.current = null;
        setUnavailablePreviews((map) => ({ ...map, [id]: true }));
        setPreviewState(null);
        showToast("No audio preview available");
        return;
      }

      setPreviewState({ id, status: "loading", progress: 0, currentTime: 0, duration: 30 });

      if (previewUrl === undefined) {
        const controller = new AbortController();
        previewAbortRef.current = controller;
        const params = new URLSearchParams();
        if (recording.isrcs.length > 0) {
          params.set("isrcs", recording.isrcs.slice(0, 3).join(","));
        }
        params.set("track", recording.title);
        if (recording.artists[0]) {
          params.set("artist", recording.artists[0]);
        }

        try {
          const response = await fetch(`/api/preview?${params.toString()}`, {
            headers: { Accept: "application/json" },
            signal: controller.signal,
          });
          if (!response.ok) {
            throw new Error("Preview unavailable");
          }
          const data = (await response.json()) as PreviewResponse;
          if (controller.signal.aborted || requestId !== previewRequestIdRef.current) {
            return;
          }
          previewUrl = data.previewUrl ?? null;
          previewCacheRef.current.set(cacheKey, previewUrl);
        } catch {
          if (controller.signal.aborted || requestId !== previewRequestIdRef.current) {
            return;
          }
          activePreviewIdRef.current = null;
          setPreviewState(null);
          showToast("Preview unavailable right now");
          return;
        }
      }

      if (requestId !== previewRequestIdRef.current || !mountedRef.current) {
        return;
      }

      if (!previewUrl) {
        activePreviewIdRef.current = null;
        setUnavailablePreviews((map) => ({ ...map, [id]: true }));
        setPreviewState(null);
        showToast("No audio preview available");
        return;
      }

      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.preload = "auto";
      audio.onloadedmetadata = () => {
        if (activePreviewIdRef.current !== id || !mountedRef.current) return;
        const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
        setPreviewState((state) => (state && state.id === id ? { ...state, duration } : state));
      };
      audio.ontimeupdate = () => {
        if (activePreviewIdRef.current !== id || !mountedRef.current) return;
        const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
        setPreviewState((state) =>
          state && state.id === id
            ? {
                ...state,
                progress: Math.min(1, audio.currentTime / duration),
                currentTime: audio.currentTime,
                duration,
              }
            : state,
        );
      };
      audio.onended = () => {
        if (activePreviewIdRef.current !== id || !mountedRef.current) return;
        activePreviewIdRef.current = null;
        setPreviewState(null);
      };
      audio.onerror = () => {
        if (activePreviewIdRef.current !== id || !mountedRef.current) return;
        activePreviewIdRef.current = null;
        setUnavailablePreviews((map) => ({ ...map, [id]: true }));
        setPreviewState(null);
        showToast("No audio preview available");
      };

      audio.src = previewUrl;
      audio.currentTime = 0;
      try {
        await audio.play();
        if (requestId === previewRequestIdRef.current && mountedRef.current) {
          const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
          setPreviewState({ id, status: "playing", progress: 0, currentTime: 0, duration });
        }
      } catch (playError) {
        if (requestId !== previewRequestIdRef.current || !mountedRef.current) return;
        if (playError instanceof DOMException && playError.name === "NotAllowedError") {
          setPreviewState({ id, status: "paused", progress: 0, currentTime: 0, duration: 30 });
          showToast("Tap Preview again to play");
        } else {
          activePreviewIdRef.current = null;
          setUnavailablePreviews((map) => ({ ...map, [id]: true }));
          setPreviewState(null);
          showToast("No audio preview available");
        }
      }
    },
    [previewState, showToast, stopPreview],
  );

  useEffect(() => {
    mountedRef.current = true;
    const artworkAbortController = artworkAbortRef.current;
    return () => {
      mountedRef.current = false;
      searchRequestIdRef.current += 1;
      suggestionRequestIdRef.current += 1;
      previewRequestIdRef.current += 1;
      searchAbortRef.current?.abort();
      popularAbortRef.current?.abort();
      suggestionAbortRef.current?.abort();
      previewAbortRef.current?.abort();
      artworkAbortController.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current = null;
      }
      if (suggestionTimerRef.current !== null) {
        window.clearTimeout(suggestionTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    popularAbortRef.current = controller;

    void fetch(`/api/popular?limit=${POPULAR_TRACKS_COUNT}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Popular tracks unavailable");
        }
        return (await response.json()) as PopularResponse;
      })
      .then((data) => {
        if (!mountedRef.current || controller.signal.aborted) {
          return;
        }
        setPopularConfigured(data.configured);
        setPopularTracks(data.tracks);
      })
      .catch(() => {
        if (mountedRef.current && !controller.signal.aborted) {
          setPopularConfigured(false);
          setPopularTracks([]);
        }
      })
      .finally(() => {
        if (mountedRef.current && !controller.signal.aborted) {
          setPopularLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (popularAbortRef.current === controller) {
        popularAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if ((!genreBrowserOpen && !moreOpen) || genresLoaded) {
      return;
    }

    const controller = new AbortController();
    setGenresLoading(true);
    setGenresMessage("");

    void fetch("/api/genres", {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json()) as GenreListResponse | ApiErrorResponse;
        if (!response.ok || "error" in data) {
          throw new Error("error" in data ? data.error : "Genres are temporarily unavailable.");
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }
        setGenreOptions(data.genres);
        setGenresLoaded(true);
        if (!data.configured) {
          setGenresMessage("Genre browsing needs Spotify credentials.");
        } else if (data.genres.length === 0) {
          setGenresMessage("No genres available right now.");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setGenresMessage(
            error instanceof Error ? error.message : "Genres are temporarily unavailable.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setGenresLoading(false);
        }
      });

    return () => controller.abort();
  }, [genreBrowserOpen, moreOpen, genresLoaded]);

  const fetchArtwork = useCallback(
    async (name: string, artistName: string): Promise<string | null> => {
      const key = artworkKey(name, artistName);
      const cachedUrl = artworkCacheRef.current.get(key);
      if (cachedUrl) {
        return cachedUrl;
      }

      const existingRequest = artworkRequestsRef.current.get(key);
      if (existingRequest) {
        return existingRequest;
      }

      const request = fetch(
        `/api/artwork?track=${encodeURIComponent(name)}&artist=${encodeURIComponent(artistName)}`,
        {
          headers: { Accept: "application/json" },
          signal: artworkAbortRef.current.signal,
        },
      )
        .then(async (response) => {
          if (!response.ok) {
            throw new Error("Artwork lookup failed");
          }
          return (await response.json()) as ArtworkResponse;
        })
        .then((data) => {
          if (!data.artworkUrl) {
            return null;
          }

          artworkCacheRef.current.set(key, data.artworkUrl);
          while (artworkCacheRef.current.size > MAX_ARTWORK_CACHE_ENTRIES) {
            const oldestKey = artworkCacheRef.current.keys().next().value;
            if (!oldestKey) {
              break;
            }
            artworkCacheRef.current.delete(oldestKey);
          }
          if (mountedRef.current) {
            setArtworkUrls((current) =>
              current[key] ? current : { ...current, [key]: data.artworkUrl! },
            );
          }
          return data.artworkUrl;
        })
        .catch(() => null)
        .finally(() => {
          artworkRequestsRef.current.delete(key);
        });

      artworkRequestsRef.current.set(key, request);
      return request;
    },
    [],
  );

  useEffect(() => {
    if (!spotifyConfigured || results.length === 0) {
      return;
    }

    for (const result of results.slice(0, MAX_ARTWORK_RESULTS)) {
      if (!result.artworkUrl && result.artists[0]) {
        void fetchArtwork(result.title, result.artists[0]).then((url) => {
          if (!url || !mountedRef.current) {
            return;
          }
          setResults((current) =>
            current.map((item) =>
              item.id === result.id && !item.artworkUrl ? { ...item, artworkUrl: url } : item,
            ),
          );
        });
      }
    }
  }, [fetchArtwork, spotifyConfigured, results]);

  useEffect(() => {
    const term = mainQuery.trim();

    if (skipNextSuggestionRef.current) {
      skipNextSuggestionRef.current = false;
      return;
    }

    const requestId = suggestionRequestIdRef.current + 1;
    suggestionRequestIdRef.current = requestId;
    if (suggestionTimerRef.current !== null) {
      window.clearTimeout(suggestionTimerRef.current);
      suggestionTimerRef.current = null;
    }
    suggestionAbortRef.current?.abort();
    suggestionAbortRef.current = null;

    if (term.length < 2) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSuggestionsLoading(false);
      setSuggestionMessage("");
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    suggestionAbortRef.current = controller;
    const timer = window.setTimeout(async () => {
      if (requestId !== suggestionRequestIdRef.current) {
        return;
      }
      setSuggestionsLoading(true);
      try {
        const response = await fetch(`/api/suggestions?track=${encodeURIComponent(term)}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const data = (await response.json()) as SuggestionResponse | ApiErrorResponse;
        if (controller.signal.aborted || requestId !== suggestionRequestIdRef.current) {
          return;
        }
        if (!response.ok || "error" in data) {
          setSuggestions([]);
          setSuggestionsOpen(true);
          setSuggestionMessage("Live suggestions unavailable — press Search to look up directly");
          setActiveIndex(-1);
          return;
        }

        setSpotifyConfigured(data.configured);
        setSuggestions(data.suggestions);
        setSuggestionMessage("");
        setSuggestionsOpen(data.configured);
        setHiddenExpanded(false);
        setActiveIndex(-1);
      } catch {
        if (!controller.signal.aborted && requestId === suggestionRequestIdRef.current) {
          setSuggestions([]);
          setSuggestionsOpen(true);
          setSuggestionMessage("Live suggestions unavailable — press Search to look up directly");
          setActiveIndex(-1);
        }
      } finally {
        if (!controller.signal.aborted && requestId === suggestionRequestIdRef.current) {
          setSuggestionsLoading(false);
        }
      }
    }, 280);
    suggestionTimerRef.current = timer;

    return () => {
      if (suggestionTimerRef.current === timer) {
        window.clearTimeout(timer);
        suggestionTimerRef.current = null;
      }
      controller.abort();
    };
  }, [mainQuery]);

  useEffect(() => {
    if (!suggestionsOpen || suggestions.length === 0) {
      return;
    }

    const visibleSuggestions = hiddenExpanded ? suggestions : suggestions.slice(0, 1);
    for (const suggestion of visibleSuggestions) {
      if (!suggestion.artworkUrl) {
        void fetchArtwork(suggestion.name, suggestion.artist);
      }
    }
  }, [fetchArtwork, hiddenExpanded, suggestions, suggestionsOpen]);

  useEffect(() => {
    if (activeIndex < 0) {
      return;
    }
    document.getElementById(`suggestion-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  useEffect(() => {
    if (!hiddenExpanded && activeIndex > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, hiddenExpanded]);

  const closeSuggestions = useCallback(() => {
    suggestionRequestIdRef.current += 1;
    suggestionAbortRef.current?.abort();
    suggestionAbortRef.current = null;
    if (suggestionTimerRef.current !== null) {
      window.clearTimeout(suggestionTimerRef.current);
      suggestionTimerRef.current = null;
    }
    setSuggestionsOpen(false);
    setSuggestionsLoading(false);
    setActiveIndex(-1);
  }, []);

  const handleClearAll = useCallback(() => {
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    searchRequestIdRef.current += 1;
    stopPreview();
    closeSuggestions();

    setMainQuery("");
    setArtist("");
    setGenreBrowserOpen(false);
    setActiveGenre("");
    setResults([]);
    setHasSearched(false);
    setIsSearching(false);
    setError("");
    setNotice("");
    setCopiedIsrc(null);
    setHiddenExpanded(false);

    mainQueryRef.current?.focus();
  }, [closeSuggestions, stopPreview]);

  const performSearch = useCallback(async (parts: SearchParts, presetArtwork?: string) => {
    searchAbortRef.current?.abort();
    stopPreview();
    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    setHasSearched(true);
    setGenreBrowserOpen(false);
    setActiveGenre("");
    setError("");
    setNotice("");
    setCopiedIsrc(null);

    const params = new URLSearchParams();
    if (parts.query) {
      params.set("query", parts.query);
    }
    if (parts.artist) {
      params.set("artist", parts.artist);
    }
    if (parts.track) {
      params.set("track", parts.track);
    }
    params.set("limit", String(MAX_RESULTS));

    try {
      const response = await fetch(`/api/search?${params.toString()}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const data = (await response.json()) as SearchResponse | ApiErrorResponse;
      if (controller.signal.aborted || requestId !== searchRequestIdRef.current) {
        return;
      }

      if (!response.ok || "error" in data) {
        throw new Error("error" in data ? data.error : "Search failed");
      }

      const nextResults = data.recordings.map((recording, index) =>
        index === 0 && presetArtwork && !recording.artworkUrl
          ? { ...recording, artworkUrl: presetArtwork }
          : recording,
      );
      setResults(nextResults);
      setNotice(data.notice ?? "");
      setSpotifyConfigured(data.spotifyConfigured);
    } catch (searchError) {
      if (controller.signal.aborted || requestId !== searchRequestIdRef.current) {
        return;
      }
      setResults([]);
      setError(
        searchError instanceof Error
          ? searchError.message
          : "Search failed. Wait a moment and try again.",
      );
    } finally {
      if (!controller.signal.aborted && requestId === searchRequestIdRef.current) {
        setIsSearching(false);
      }
    }
  }, [stopPreview]);

  const toggleGenreBrowser = useCallback(() => {
    if (!genreBrowserOpen) {
      stopPreview();
      closeSuggestions();
      searchAbortRef.current?.abort();
      searchAbortRef.current = null;
      searchRequestIdRef.current += 1;
      setIsSearching(false);
    }
    setGenreBrowserOpen((current) => !current);
  }, [closeSuggestions, genreBrowserOpen, stopPreview]);

  const performGenreSearch = useCallback(
    async (genre: string) => {
      const nextGenre = genre.trim();
      if (!nextGenre) {
        return;
      }

      stopPreview();
      closeSuggestions();
      searchAbortRef.current?.abort();
      const requestId = searchRequestIdRef.current + 1;
      searchRequestIdRef.current = requestId;
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setMainQuery("");
      setArtist("");
      setGenreBrowserOpen(false);
      setActiveGenre(nextGenre);
      setResults([]);
      setIsSearching(true);
      setHasSearched(true);
      setError("");
      setNotice("");
      setCopiedIsrc(null);

      try {
        const response = await fetch(`/api/genres?genre=${encodeURIComponent(nextGenre)}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const data = (await response.json()) as GenreTracksResponse | ApiErrorResponse;
        if (controller.signal.aborted || requestId !== searchRequestIdRef.current) {
          return;
        }
        if (!response.ok || "error" in data) {
          throw new Error("error" in data ? data.error : "Genre lookup failed");
        }

        setResults(data.recordings);
        setSpotifyConfigured(data.configured);
      } catch (genreError) {
        if (controller.signal.aborted || requestId !== searchRequestIdRef.current) {
          return;
        }
        setResults([]);
        setError(
          genreError instanceof Error
            ? genreError.message
            : "Genre lookup failed. Wait a moment and try again.",
        );
      } finally {
        if (!controller.signal.aborted && requestId === searchRequestIdRef.current) {
          setIsSearching(false);
        }
      }
    },
    [closeSuggestions, stopPreview],
  );

  const searchPopularTrack = useCallback(
    (popularTrack: TrackSuggestion) => {
      const nextQuery = `${popularTrack.name} ${popularTrack.artist}`;
      if (nextQuery !== mainQuery) {
        skipNextSuggestionRef.current = true;
        setMainQuery(nextQuery);
      }
      setArtist(popularTrack.artist);
      closeSuggestions();
      void performSearch({
        query: "",
        artist: popularTrack.artist,
        track: popularTrack.name,
      });
    },
    [closeSuggestions, mainQuery, performSearch],
  );

  const isTrackSaved = useCallback(
    (name: string, artist: string) =>
      savedTracks.some((item) => item.id === savedTrackKey(name, artist)),
    [savedTracks],
  );

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      closeSuggestions();
      const parts: SearchParts = {
        query: mainQuery.trim(),
        artist: artist.trim(),
        track: "",
      };

      if (!parts.query && !parts.artist && !parts.track) {
        setError("Enter a search term above.");
        return;
      }

      void performSearch(parts);
    },
    [artist, closeSuggestions, mainQuery, performSearch],
  );

  const copyIsrc = useCallback(
    async (value: string) => {
      const copied = await writeClipboardText(`isrc:${value}`);

      if (!copied) {
        showToast("Copy failed");
        return;
      }

      setCopiedIsrc(value);
      showToast(`Copied ${value}`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedIsrc(null);
      }, 1_200);
    },
    [showToast],
  );

  const copySavedIsrcs = useCallback(
    async (isrcs: string[]) => {
      if (isrcs.length === 0) {
        showToast("No ISRC saved for this track");
        return;
      }
      if (isrcs.length === 1) {
        await copyIsrc(isrcs[0]);
        return;
      }
      const copied = await writeClipboardText(isrcs.map((isrc) => `isrc:${isrc}`).join("\n"));
      if (!copied) {
        showToast("Copy failed");
        return;
      }
      showToast(`Copied ${isrcs.length} ISRCs`);
    },
    [copyIsrc, showToast],
  );

  const handleSavedTrackSelect = useCallback(
    async (savedTrack: SavedTrack) => {
      if (savedTrack.isrcs.length > 0) {
        await copySavedIsrcs(savedTrack.isrcs);
        return;
      }
      if (pendingSaves[savedTrack.id]) {
        return;
      }
      setPendingSaves((current) => ({ ...current, [savedTrack.id]: true }));
      showToast(`Looking up ISRC for ${savedTrack.name}…`);
      try {
        const isrcs = await fetchIsrcsForTrack(savedTrack.name, savedTrack.artist);
        if (isrcs.length === 0) {
          showToast("No ISRC found for this track");
          return;
        }
        const next = savedTracksRef.current.map((item) =>
          item.id === savedTrack.id ? { ...item, isrcs } : item,
        );
        savedTracksRef.current = next;
        setSavedTracks(next);
        try {
          window.localStorage.setItem(SAVED_TRACKS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Storage optional.
        }
        await copySavedIsrcs(isrcs);
      } finally {
        setPendingSaves((current) => {
          const next = { ...current };
          delete next[savedTrack.id];
          return next;
        });
      }
    },
    [copySavedIsrcs, fetchIsrcsForTrack, pendingSaves, showToast],
  );

  const selectSuggestion = useCallback(
    (index: number) => {
      const suggestion = suggestions[index];
      if (!suggestion) {
        return;
      }

      const nextQuery = `${suggestion.name} ${suggestion.artist}`;
      if (nextQuery !== mainQuery) {
        skipNextSuggestionRef.current = true;
        setMainQuery(nextQuery);
      }
      setArtist(suggestion.artist);
      closeSuggestions();
      const key = artworkKey(suggestion.name, suggestion.artist);
      void performSearch(
        {
          query: "",
          artist: suggestion.artist,
          track: suggestion.name,
        },
        artworkUrls[key] ?? suggestion.artworkUrl,
      );
    },
    [artworkUrls, closeSuggestions, mainQuery, performSearch, suggestions],
  );

  const handleMainKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (!suggestionsOpen || suggestions.length === 0) {
        if (event.key === "Escape") {
          closeSuggestions();
        }
        return;
      }

      const lastVisibleIndex = hiddenExpanded ? suggestions.length - 1 : 0;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((current) => Math.min(current + 1, lastVisibleIndex));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((current) => Math.max(current - 1, 0));
      } else if (event.key === "Enter" && activeIndex >= 0 && activeIndex <= lastVisibleIndex) {
        event.preventDefault();
        selectSuggestion(activeIndex);
      } else if (event.key === "Escape") {
        closeSuggestions();
      }
    },
    [activeIndex, closeSuggestions, hiddenExpanded, selectSuggestion, suggestions, suggestionsOpen],
  );

  useEffect(() => {
    const onDocumentMouseDown = (event: MouseEvent) => {
      if (mainFieldRef.current && !mainFieldRef.current.contains(event.target as Node)) {
        closeSuggestions();
      }
    };

    document.addEventListener("mousedown", onDocumentMouseDown);
    return () => document.removeEventListener("mousedown", onDocumentMouseDown);
  }, [closeSuggestions]);

  const renderSuggestion = (suggestion: TrackSuggestion, index: number) => {
    const key = artworkKey(suggestion.name, suggestion.artist);
    const artworkUrl = artworkUrls[key] ?? suggestion.artworkUrl;
    const isActive = activeIndex === index;

    return (
      <button
        className={`suggest-item${index === 0 ? " top-match" : ""}${isActive ? " active" : ""}`}
        data-index={index}
        id={`suggestion-${index}`}
        key={`${key}-${index}`}
        type="button"
        role="option"
        aria-selected={isActive}
        onMouseDown={(event) => event.preventDefault()}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => selectSuggestion(index)}
      >
        <span className="suggest-left">
          {artworkUrl ? (
            <img className="suggest-art" src={artworkUrl} alt="" loading="lazy" />
          ) : (
            <PlaceholderArt />
          )}
          <span className="suggest-text">
            <span className="suggest-title">{suggestion.name}</span>
            <span className="suggest-artist">{suggestion.artist}</span>
          </span>
        </span>
        <span className="suggest-hint">Enter</span>
      </button>
    );
  };

  const renderOutput = () => {
    if (genreBrowserOpen) {
      return (
        <GenreBrowser
          genres={genreOptions}
          loading={genresLoading}
          message={genresMessage}
          onSelect={(genre) => void performGenreSearch(genre)}
        />
      );
    }

    if (isSearching) {
      return (
        <div className="status" role="status">
          <span className="spinner" />
          &nbsp;&nbsp;{activeGenre ? `Loading ${activeGenre} tracks…` : "Searching recordings…"}
        </div>
      );
    }

    if (error) {
      return (
        <div className="status error" role="alert">
          {error}
          <br />
          <span className="status-hint">Wait a moment and try again.</span>
        </div>
      );
    }

    if (results.length === 0) {
      if (notice) {
        return <div className="status">{notice}</div>;
      }
      return hasSearched ? (
        <div className="status">
          {activeGenre
            ? `No ${activeGenre} tracks found. Try another genre.`
            : "No recordings found. Try different terms."}
        </div>
      ) : null;
    }

    return (
      <>
        {activeGenre ? (
          <div className="genre-results-head">
            <span>{activeGenre}</span>
            <img
              className="genre-browser-icon-thing"
              alt="Spotify Logo"
              src="https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Spotify_icon.svg/1280px-Spotify_icon.svg.png"
            />
          </div>
        ) : null}
        <div className="results">
          {results.map((result, index) => {
            const isActivePreview = previewState?.id === result.id;
            const status: PreviewStatus = unavailablePreviews[result.id]
              ? "unavailable"
              : isActivePreview
                ? previewState.status
                : "idle";
            return (
              <ResultCard
                key={`${result.id}-${index}`}
                recording={result}
                index={index}
                artworkUrl={result.artworkUrl}
                copiedIsrc={copiedIsrc}
                onCopy={(value) => void copyIsrc(value)}
                saved={isTrackSaved(result.title, result.artists[0] || "Unknown artist")}
                onToggleSave={() => toggleRecordingSaved(result)}
                previewStatus={status}
                previewProgress={isActivePreview ? previewState.progress : 0}
                previewTime={isActivePreview ? previewState.currentTime : 0}
                previewDuration={isActivePreview ? previewState.duration : 30}
                onTogglePreview={() => void togglePreview(result)}
                onSeekPreview={(ratio) => seekPreview(result.id, ratio)}
              />
            );
          })}
        </div>
        {notice ? <div className="status status-notice">{notice}</div> : null}
      </>
    );
  };

  const showPopularTracks =
    !genreBrowserOpen &&
    !activeGenre &&
    !isSearching &&
    !mainQuery.trim() &&
    !artist.trim() &&
    results.length === 0 &&
    (popularLoading || (popularConfigured && popularTracks.length > 0));

  const showSavedTracks =
    savedTracks.length > 0 &&
    results.length === 0 &&
    !isSearching &&
    !genreBrowserOpen &&
    !activeGenre;

  const canClear =
    results.length > 0 ||
    hasSearched ||
    genreBrowserOpen ||
    Boolean(mainQuery || artist || activeGenre || error);
  const hasTrailingControl = canClear || suggestionsLoading;

  return (
    <>
      <div>
        <header>
          <div className="brand-wrap">
            <h1 className="brand">ISRC Finder</h1>
            {isChristmas ? (
              <span className="brand-tagline">Merry Christmas 🎄!</span>
            ) : null}
          </div>
          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            onClick={toggleTheme}
          >
            <ThemeIcon theme={theme} />
          </button>
        </header>

        <div className="links">
          <a
            className="pill-link"
            href="https://www.gavesh.lol"
            target="_blank"
            rel="noopener noreferrer"
          >
            <GlobeIcon />
            <span>gavesh.lol</span>
          </a>
          <a
            className="pill-link donate-link"
            href="https://buymeacoffee.com/gaveshsaparamadu"
            target="_blank"
            rel="noopener noreferrer"
          >
            <CoffeeIcon />
            <span>Donate</span>
          </a>
          <GuideButton />
          <InstallButton />
          {feedbackEnabled ? <FeedbackButton /> : null}
        </div>

        <form id="searchForm" autoComplete="off" onSubmit={handleSubmit}>
          <div
            className="field main-field"
            ref={mainFieldRef}
            data-trailing={hasTrailingControl ? "true" : undefined}
          >
            <input
              type="text"
              id="mainQuery"
              placeholder="Start typing a track or artist…"
              aria-label="Track or artist search"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="search"
              enterKeyHint="search"
              ref={mainQueryRef}
              value={mainQuery}
              role="combobox"
              aria-haspopup="listbox"
              aria-autocomplete="list"
              aria-controls="suggest-primary-options suggest-hidden-options"
              aria-expanded={suggestionsOpen}
              aria-activedescendant={activeIndex >= 0 ? `suggestion-${activeIndex}` : undefined}
              onChange={(event) => setMainQuery(event.target.value)}
              onKeyDown={handleMainKeyDown}
            />
            <div className="field-trailing">
              {suggestionsLoading ? (
                <span className="spinner suggest-spinner" aria-hidden="true" />
              ) : null}
              {canClear ? (
                <button
                  className="clear-btn"
                  type="button"
                  aria-label="Clear search and results"
                  title="Clear search and results"
                  onClick={handleClearAll}
                >
                  <CloseIcon />
                </button>
              ) : null}
            </div>
            <div
              className={`suggest-panel${suggestionsOpen ? " open" : ""}`}
              id="suggestPanel"
              aria-hidden={!suggestionsOpen}
            >
              {suggestions.length === 0 ? (
                <div className="suggest-status" role="status">
                  {suggestionsLoading
                    ? "Searching suggestions…"
                    : suggestionMessage || "No matches — press Search to look up directly"}
                </div>
              ) : (
                <>
                  <div
                    className="suggest-primary-options"
                    id="suggest-primary-options"
                    role="listbox"
                    aria-label="Top track suggestion"
                  >
                    {renderSuggestion(suggestions[0], 0)}
                  </div>
                  {suggestions.length > 1 ? (
                    <>
                      <button
                        className={`suggest-toggle${hiddenExpanded ? " expanded" : ""}`}
                        type="button"
                        onClick={() => setHiddenExpanded((current) => !current)}
                      >
                        <span>
                          {hiddenExpanded
                            ? `Hide (${suggestions.length - 1})`
                            : `View hidden (${suggestions.length - 1})`}
                        </span>
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </button>
                      <div
                        className={`suggest-hidden-group${hiddenExpanded ? " open" : ""}`}
                        id="suggest-hidden-options"
                        role="listbox"
                        aria-label="More track suggestions"
                      >
                        {suggestions
                          .slice(1)
                          .map((suggestion, index) => renderSuggestion(suggestion, index + 1))}
                      </div>
                    </>
                  ) : null}
                </>
              )}
            </div>
          </div>
          <button
            className="view-all-btn"
            type="button"
            aria-expanded={genreBrowserOpen}
            aria-controls="genre-browser"
            aria-label={genreBrowserOpen ? "Close genre browser" : "View all genres"}
            title="Browse genres"
            onClick={toggleGenreBrowser}
          >
            <LayoutGrid size={18} aria-hidden="true" />
          </button>
          <button
            type="submit"
            id="submitBtn"
            className="icon-btn"
            disabled={isSearching}
            aria-label="Search"
            title="Search"
          >
            <SearchIcon />
          </button>
        </form>

        <button
          className={`more-toggle${moreOpen ? " expanded" : ""}`}
          type="button"
          aria-expanded={moreOpen}
          aria-controls="more-fields"
          onClick={() => setMoreOpen((current) => !current)}
        >
          <span>{moreOpen ? "Less" : "More"}</span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        <div className={`more-fields${moreOpen ? " open" : ""}`} id="more-fields">
          <div className="quick-fields">
            <ArtistField value={artist} onChange={setArtist} onSelect={(name) => {
              closeSuggestions();
              setMainQuery("");
              void performSearch({ query: "", artist: name, track: "" });
            }} />
            <details className="genre-select-wrap" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }} onKeyDown={(event) => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}>
              <summary className="genre-select" aria-label="Browse by genre">
                <span>{activeGenre || (genresLoading ? "Loading…" : "Genre")}</span>
                <ChevronDown aria-hidden="true" />
              </summary>
              <div className="genre-select-list" aria-label="Genres">
                {genreOptions.map((genre) => (
                  <button key={genre.name} type="button" onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); void performGenreSearch(genre.name); }}>
                    {genre.name}
                  </button>
                ))}
                {!genresLoading && genreOptions.length === 0 ? <span>No genres available</span> : null}
              </div>
            </details>
          </div>
          {genresMessage ? <p className="genre-select-message" role="status">{genresMessage}</p> : null}
        </div>

        {showPopularTracks ? (
          <section className="popular" aria-labelledby="popular-heading">
            <div className="popular-heading" id="popular-heading">
              <span>Popular on Spotify</span>
              <span>{popularLoading ? "Loading…" : "Tap to search"}</span>
            </div>
            {popularLoading && popularTracks.length === 0 ? (
              <ul className="popular-list" aria-label="Loading popular tracks">
                {Array.from({ length: POPULAR_TRACKS_COUNT }, (_, index) => (
                  <li className="track-row track-row--skeleton" key={index} aria-hidden="true" />
                ))}
              </ul>
            ) : (
              <ul className="popular-list">
                {popularTracks.slice(0, POPULAR_TRACKS_COUNT).map((popularTrack, index) => (
                  <TrackRow
                    key={savedTrackKey(popularTrack.name, popularTrack.artist)}
                    track={popularTrack}
                    index={index}
                    saved={isTrackSaved(popularTrack.name, popularTrack.artist)}
                    onSelect={() => searchPopularTrack(popularTrack)}
                    onToggleSave={() => void toggleSuggestionSaved(popularTrack)}
                    saveDisabled={
                      !!pendingSaves[savedTrackKey(popularTrack.name, popularTrack.artist)]
                    }
                  />
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {showSavedTracks ? (
          <section className="saved-tracks" aria-labelledby="saved-heading">
            <div className="popular-heading" id="saved-heading">
              <span>Saved tracks</span>
              <span>{savedExpanded ? "Showing all" : `${savedTracks.length} saved`}</span>
            </div>
            <ul className="popular-list saved-list">
              {(savedExpanded ? savedTracks : savedTracks.slice(0, SAVED_TRACK_PREVIEW_COUNT)).map(
                (savedTrack, index) => (
                  <TrackRow
                    key={savedTrack.id}
                    track={savedTrack}
                    index={index}
                    saved
                    onSelect={() => void handleSavedTrackSelect(savedTrack)}
                    onToggleSave={() => toggleSavedTrack(savedTrack)}
                    saveDisabled={!!pendingSaves[savedTrack.id]}
                    selectAriaLabel={
                      savedTrack.isrcs.length > 0
                        ? `Copy ISRC for ${savedTrack.name} by ${savedTrack.artist}`
                        : `Search ${savedTrack.name} by ${savedTrack.artist}`
                    }
                    selectTitle={
                      savedTrack.isrcs.length === 1
                        ? `Copy ${savedTrack.isrcs[0]}`
                        : savedTrack.isrcs.length > 1
                          ? `Copy ${savedTrack.isrcs.length} ISRCs`
                          : undefined
                    }
                  />
                ),
              )}
            </ul>
            {savedTracks.length > SAVED_TRACK_PREVIEW_COUNT ? (
              <button
                className={`view-more${savedExpanded ? " expanded" : ""}`}
                type="button"
                aria-expanded={savedExpanded}
                onClick={() => setSavedExpanded((current) => !current)}
              >
                <span>{savedExpanded ? "View Less" : "View More"}</span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            ) : null}
          </section>
        ) : null}

        <div id="output">{renderOutput()}</div>
      </div>
      <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
      {feedbackEnabled ? <HelpfulPrompt active={hasSearched && results.length > 0} /> : null}
    </>
  );
}
