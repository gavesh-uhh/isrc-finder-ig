import assert from "node:assert/strict";
import { test } from "node:test";

import { getTrackPreview } from "./preview";

test("returns exact Deezer ISRC preview without calling iTunes fallback", async (context) => {
  const requested: string[] = [];
  context.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    requested.push(url);
    return Response.json({
      title: "Sample Song",
      preview: "https://cdnt-preview.dzcdn.net/api/sample.mp3",
    });
  });

  const result = await getTrackPreview({
    isrcs: ["USAT21203281"],
    track: "Sample Song",
    artist: "Sample Artist",
  });

  assert.deepEqual(result, {
    previewUrl: "https://cdnt-preview.dzcdn.net/api/sample.mp3",
    source: "deezer",
  });
  assert.equal(requested.length, 1);
  assert.match(requested[0], /api\.deezer\.com\/track\/isrc:USAT21203281/);
});

test("falls back to iTunes when Deezer ISRC has no preview and prefers original over remix", async (context) => {
  context.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("api.deezer.com/track/isrc:")) {
      return Response.json({ error: { type: "DataException", message: "no data" } });
    }
    if (url.includes("itunes.apple.com/search")) {
      return Response.json({
        results: [
          {
            trackName: "Midnight Echo (Remix)",
            artistName: "Test Band",
            previewUrl: "https://audio-ssl.itunes.apple.com/remix.m4a",
          },
          {
            trackName: "Midnight Echo",
            artistName: "Test Band",
            previewUrl: "https://audio-ssl.itunes.apple.com/original.m4a",
          },
        ],
      });
    }
    return Response.json({ data: [] });
  });

  const result = await getTrackPreview({
    isrcs: ["GBAYE0601498"],
    track: "Midnight Echo",
    artist: "Test Band",
  });

  assert.deepEqual(result, {
    previewUrl: "https://audio-ssl.itunes.apple.com/original.m4a",
    source: "itunes",
  });
});

test("rejects non-HTTPS preview URLs and returns null when no match exists", async (context) => {
  context.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("api.deezer.com/track/isrc:")) {
      return Response.json({ preview: "http://insecure.example.com/audio.mp3" });
    }
    if (url.includes("itunes.apple.com/search")) {
      return Response.json({
        results: [
          {
            trackName: "Unrelated Track",
            artistName: "Someone Else",
            previewUrl: "https://audio-ssl.itunes.apple.com/other.m4a",
          },
        ],
      });
    }
    return Response.json({ data: [] });
  });

  const result = await getTrackPreview({
    isrcs: ["ZZ0000000001"],
    track: "Missing Song",
    artist: "Ghost Artist",
  });

  assert.deepEqual(result, { previewUrl: null });
});
