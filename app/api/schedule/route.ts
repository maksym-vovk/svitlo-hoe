import { NextResponse } from "next/server";
import { parseHoeSchedule, SOURCE_URL } from "@/lib/parseHoeSchedule";
import type { ScheduleResponse } from "@/lib/types";

const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;
const USER_AGENT =
  "electricity-app/1.0 (personal schedule viewer; contact: local)";

type CacheEntry = {
  expiresAt: number;
  payload: ScheduleResponse;
};

let cache: CacheEntry | null = null;

async function fetchHoeHtml(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(SOURCE_URL, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HOE responded with ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function loadSchedule(force: boolean): Promise<ScheduleResponse> {
  const now = Date.now();
  if (!force && cache && cache.expiresAt > now) {
    return { ...cache.payload, cached: true };
  }

  const html = await fetchHoeHtml();
  const days = parseHoeSchedule(html);
  const payload: ScheduleResponse = {
    days,
    fetchedAt: new Date().toISOString(),
    source: SOURCE_URL,
  };
  cache = { expiresAt: now + CACHE_TTL_MS, payload };
  return { ...payload, cached: false };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get("force") === "1";

  try {
    const payload = await loadSchedule(force);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не вдалося завантажити графік";

    if (cache) {
      return NextResponse.json(
        {
          ...cache.payload,
          cached: true,
          stale: true,
          error: message,
        },
        { status: 200 },
      );
    }

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
