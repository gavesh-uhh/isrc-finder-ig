import { cacheKey, cached } from "./cache";
import { getRequestSignal, readJson } from "./http";
import { normalizeIsrc, normalizeTrackKey, safeHttpsUrl, uniqueStrings } from "./query";
import type { PreviewResponse } from "./types";

const PREVIEW_CACHE_TTL = 5 * 60 * 1_000;
const PREVIEW_TIMEOUT_MS = 5_000;
const MAX_ISRC_LOOKUPS = 2;
const VARIANT_PATTERN = /\b(remix|live|acoustic|karaoke|instrumental|cover|tribute|slowed|reverb|sped up|nightcore|edit|demo)\b/i;

interface DeezerTrack {
  title?: string;
  preview?: string;
  artist?: { name?: string };
  error?: unknown;
}

interface DeezerSearchResponse {
  data?: DeezerTrack[];
}

interface ItunesTrack {
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
}

interface ItunesSearchResponse {
  results?: ItunesTrack[];
}

function tokenize(value: string): string[] {
  return normalizeTrackKey(value).split(" ").filter(Boolean);
}

function wordOverlapScore(candidate: string, query: string): number {
  const queryWords = tokenize(query);
  if (queryWords.length === 0) return 0;
  const candidateWords = new Set(tokenize(candidate));
  let matched = 0;
  for (const word of queryWords) {
    if (candidateWords.has(word)) matched += 1;
  }
  return matched / queryWords.length;
}

function scoreMatch(
  candidateTitle: string,
  candidateArtist: string,
  queryTrack: string,
  queryArtist: string,
): number {
  const normCandidateTitle = normalizeTrackKey(candidateTitle);
  const normQueryTrack = normalizeTrackKey(queryTrack);
  const titleOverlap = wordOverlapScore(candidateTitle, queryTrack);

  if (!normCandidateTitle || (normCandidateTitle !== normQueryTrack && titleOverlap < 0.8)) {
    return -1;
  }

  let score = normCandidateTitle === normQueryTrack ? 100 : Math.round(titleOverlap * 70);

  if (queryArtist) {
    const normCandidateArtist = normalizeTrackKey(candidateArtist);
    const normQueryArtist = normalizeTrackKey(queryArtist);
    const artistOverlap = wordOverlapScore(candidateArtist, queryArtist);
    if (normCandidateArtist === normQueryArtist) {
      score += 40;
    } else if (artistOverlap >= 0.5) {
      score += Math.round(artistOverlap * 30);
    } else {
      score -= 20;
    }
  }

  const queryWantsVariant = VARIANT_PATTERN.test(queryTrack);
  const candidateIsVariant = VARIANT_PATTERN.test(candidateTitle);
  if (!queryWantsVariant && candidateIsVariant) {
    score -= 35;
  }

  return score;
}

function pickBestPreview<T>(
  items: T[],
  getFields: (item: T) => { title: string; artist: string; preview?: string },
  queryTrack: string,
  queryArtist: string,
): string | null {
  let bestUrl: string | null = null;
  let bestScore = -1;

  for (const item of items) {
    const { title, artist, preview } = getFields(item);
    const url = safeHttpsUrl(preview);
    if (!url) continue;
    const score = scoreMatch(title, artist, queryTrack, queryArtist);
    if (score > bestScore) {
      bestScore = score;
      bestUrl = url;
    }
  }

  return bestUrl;
}

async function lookupDeezerIsrc(isrc: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(`https://api.deezer.com/track/isrc:${encodeURIComponent(isrc)}`, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    const data = await readJson<DeezerTrack>(response, "Deezer");
    if (data.error) return null;
    return safeHttpsUrl(data.preview) ?? null;
  } catch {
    return null;
  }
}

async function lookupItunesSearch(
  track: string,
  artist: string,
  signal: AbortSignal,
): Promise<string | null> {
  try {
    const term = [track, artist].filter(Boolean).join(" ");
    const url = new URL("https://itunes.apple.com/search");
    url.searchParams.set("term", term);
    url.searchParams.set("media", "music");
    url.searchParams.set("entity", "song");
    url.searchParams.set("limit", "6");

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    const data = await readJson<ItunesSearchResponse>(response, "iTunes");
    return pickBestPreview(
      data.results ?? [],
      (item) => ({
        title: item.trackName ?? "",
        artist: item.artistName ?? "",
        preview: item.previewUrl,
      }),
      track,
      artist,
    );
  } catch {
    return null;
  }
}

async function lookupDeezerSearch(
  track: string,
  artist: string,
  signal: AbortSignal,
): Promise<string | null> {
  try {
    const query = [track, artist].filter(Boolean).join(" ");
    const url = new URL("https://api.deezer.com/search");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "5");

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    const data = await readJson<DeezerSearchResponse>(response, "Deezer");
    return pickBestPreview(
      data.data ?? [],
      (item) => ({
        title: item.title ?? "",
        artist: item.artist?.name ?? "",
        preview: item.preview,
      }),
      track,
      artist,
    );
  } catch {
    return null;
  }
}

export async function getTrackPreview(
  input: { isrcs?: string[]; track?: string; artist?: string },
  parentSignal?: AbortSignal,
): Promise<PreviewResponse> {
  const normalizedIsrcs = uniqueStrings(
    (input.isrcs ?? []).map((isrc) => normalizeIsrc(isrc)),
  ).slice(0, MAX_ISRC_LOOKUPS);
  const track = (input.track ?? "").trim();
  const artist = (input.artist ?? "").trim();

  if (normalizedIsrcs.length === 0 && !track) {
    return { previewUrl: null };
  }

  return cached(
    cacheKey("preview", [normalizedIsrcs, track.toLowerCase(), artist.toLowerCase()]),
    PREVIEW_CACHE_TTL,
    async () => {
      const signal = getRequestSignal(PREVIEW_TIMEOUT_MS, parentSignal);

      for (const isrc of normalizedIsrcs) {
        if (signal.aborted) return { previewUrl: null };
        const deezerUrl = await lookupDeezerIsrc(isrc, signal);
        if (deezerUrl) {
          return { previewUrl: deezerUrl, source: "deezer" };
        }
      }

      if (track && !signal.aborted) {
        const itunesUrl = await lookupItunesSearch(track, artist, signal);
        if (itunesUrl) {
          return { previewUrl: itunesUrl, source: "itunes" };
        }
      }

      if (track && !signal.aborted) {
        const deezerSearchUrl = await lookupDeezerSearch(track, artist, signal);
        if (deezerSearchUrl) {
          return { previewUrl: deezerSearchUrl, source: "deezer" };
        }
      }

      return { previewUrl: null };
    },
    { dedupe: !parentSignal },
  );
}
