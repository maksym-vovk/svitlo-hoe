import { NextResponse } from "next/server";
import { loadHoeSchedule } from "@/lib/fetchHoeSchedule";
import { SOURCE_URL } from "@/lib/parseHoeSchedule";
import type { ScheduleResponse } from "@/lib/types";
import { retainValidDays, validateSchedule } from "@/lib/validateSchedule";

const CACHE_TTL_MS = 5 * 60 * 1000;

type CacheEntry = {
  expiresAt: number;
  payload: ScheduleResponse;
};

let cache: CacheEntry | null = null;
let lastGood: ScheduleResponse | null = null;

function withMeta(
  payload: Omit<ScheduleResponse, "fetchedAt"> & { fetchedAt?: string },
  extra?: Partial<ScheduleResponse>,
): ScheduleResponse {
  return {
    days: payload.days,
    fetchedAt: payload.fetchedAt ?? new Date().toISOString(),
    source: payload.source || SOURCE_URL,
    ...extra,
  };
}

async function loadFresh(): Promise<ScheduleResponse> {
  const loaded = await loadHoeSchedule();
  const { days, dropped } = retainValidDays(loaded.days);
  const validation = validateSchedule(days, { requireDays: true });
  if (!validation.ok) {
    throw new Error(dropped[0] || validation.reason);
  }

  const warning = [loaded.warning, ...dropped].filter(Boolean).join("; ");
  const payload = withMeta(
    {
      days,
      source: loaded.source || SOURCE_URL,
    },
    warning ? { warning, stale: false } : { stale: false },
  );

  lastGood = { ...payload, cached: false };
  return payload;
}

async function loadSchedule(force: boolean): Promise<ScheduleResponse> {
  const now = Date.now();
  if (!force && cache && cache.expiresAt > now) {
    return { ...cache.payload, cached: true };
  }

  const payload = await loadFresh();
  cache = { expiresAt: now + CACHE_TTL_MS, payload };
  return { ...payload, cached: false };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get("force") === "1";

  try {
    const payload = await loadSchedule(force);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не вдалося завантажити графік";

    if (lastGood) {
      return NextResponse.json(
        {
          ...lastGood,
          cached: true,
          stale: true,
          error: message,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (cache) {
      return NextResponse.json(
        {
          ...cache.payload,
          cached: true,
          stale: true,
          error: message,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
