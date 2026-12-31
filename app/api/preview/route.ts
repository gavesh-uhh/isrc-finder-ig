import { NextRequest, NextResponse } from "next/server";

import { getTrackPreview } from "@/lib/preview";
import { cleanQueryPart, normalizeIsrc } from "@/lib/query";
import { checkRateLimit } from "@/lib/rate-limit";
import type { ApiErrorResponse, PreviewResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rate = checkRateLimit(request, 60, 60_000, "preview");
  if (!rate.allowed) {
    return NextResponse.json<ApiErrorResponse>(
      { error: "Too many preview requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const params = request.nextUrl.searchParams;
  const rawIsrcs = params.get("isrcs") ?? params.get("isrc") ?? "";
  const isrcs = rawIsrcs
    .split(",")
    .map((item) => normalizeIsrc(cleanQueryPart(item)))
    .filter((item): item is string => Boolean(item))
    .slice(0, 3);
  const track = cleanQueryPart(params.get("track") ?? "");
  const artist = cleanQueryPart(params.get("artist") ?? "");

  if (isrcs.length === 0 && !track) {
    return NextResponse.json<ApiErrorResponse>(
      { error: "Provide an ISRC or track name." },
      { status: 400 },
    );
  }

  if (track.length > 150 || artist.length > 150) {
    return NextResponse.json<ApiErrorResponse>(
      { error: "Preview lookup fields are too long." },
      { status: 400 },
    );
  }

  const result = await getTrackPreview({ isrcs, track, artist }, request.signal);
  return NextResponse.json<PreviewResponse>(result, {
    headers: { "Cache-Control": "private, max-age=300" },
  });
}
