import { mergeScheduleSources } from "@/lib/mergeSchedules";
import { parseHoeSchedule, SOURCE_URL } from "@/lib/parseHoeSchedule";
import type { DaySchedule } from "@/lib/types";
import { retainValidDays, validateSchedule } from "@/lib/validateSchedule";

const NEWS_INDEX_URL = "https://hoe.com.ua/post/novini-kompaniji";
const USER_AGENT =
  "svitlo-hoe/1.0 (personal schedule viewer; https://github.com/maksym-vovk/svitlo-hoe)";
const FETCH_TIMEOUT_MS = 15_000;
const MAX_NEWS_POSTS = 3;

const GPV_POST_HREF_RE =
  /href="(\/post\/(?:prognoz-gpv|pogodinni-vidkljuchennja)[^"]*)"/gi;

export type LoadScheduleResult = {
  days: DaySchedule[];
  source: string;
  warning?: string;
};

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`${url} → ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function extractGpvPostPaths(newsHtml: string): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  GPV_POST_HREF_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = GPV_POST_HREF_RE.exec(newsHtml)) !== null) {
    const path = match[1].replace(/&amp;/g, "&");
    if (seen.has(path)) continue;
    seen.add(path);
    paths.push(path);
    if (paths.length >= MAX_NEWS_POSTS) break;
  }
  return paths;
}

export async function loadHoeSchedule(): Promise<LoadScheduleResult> {
  const sources: DaySchedule[][] = [];
  const sourceLabels: string[] = [];
  const errors: string[] = [];

  try {
    const pageHtml = await fetchText(SOURCE_URL);
    const pageDays = parseHoeSchedule(pageHtml);
    sources.push(pageDays);
    sourceLabels.push("page");
  } catch (error) {
    errors.push(
      error instanceof Error ? error.message : "Помилка сторінки ГПВ",
    );
  }

  try {
    const newsIndexHtml = await fetchText(NEWS_INDEX_URL);
    const paths = extractGpvPostPaths(newsIndexHtml);
    for (const path of paths) {
      try {
        const postHtml = await fetchText(`https://hoe.com.ua${path}`);
        const postDays = parseHoeSchedule(postHtml);
        if (postDays.length > 0) {
          sources.push(postDays);
          sourceLabels.push(path);
        }
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `Помилка поста ${path}`,
        );
      }
    }
  } catch (error) {
    errors.push(
      error instanceof Error ? error.message : "Помилка стрічки новин",
    );
  }

  if (sources.length === 0) {
    throw new Error(errors[0] || "Не вдалося завантажити джерела HOE");
  }

  const merged = mergeScheduleSources(sources);
  const { days, dropped } = retainValidDays(merged);
  const validation = validateSchedule(days, { requireDays: true });
  if (!validation.ok) {
    throw new Error(dropped[0] || validation.reason);
  }

  const warnings = [...errors, ...dropped];
  return {
    days,
    source: sourceLabels.join(" + "),
    warning: warnings.length > 0 ? warnings.join("; ") : undefined,
  };
}
