import type { DaySchedule, Interval } from "./types";

const SOURCE_URL = "https://hoe.com.ua/page/pogodinni-vidkljuchennja";

const DATE_IN_LINE_RE = /(\d{1,2})\.(\d{1,2})\.(\d{4})/;
const QUEUE_LINE_RE =
  /Підчерга\s+(\d)\.(\d)\s*[–—\-]\s*([0-9:;\s\-–—]+)/gi;
const INTERVAL_RE = /(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/g;

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&#\d+;/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function toIsoDate(day: number, month: number, year: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function normalizeTime(h: number, m: number): string {
  if (h === 24 && m === 0) return "24:00";
  return `${pad2(h)}:${pad2(m)}`;
}

function parseIntervals(raw: string): Interval[] {
  const intervals: Interval[] = [];
  INTERVAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INTERVAL_RE.exec(raw)) !== null) {
    const fromH = Number(match[1]);
    const fromM = Number(match[2]);
    const toH = Number(match[3]);
    const toM = Number(match[4]);
    if (
      fromH > 24 ||
      toH > 24 ||
      fromM > 59 ||
      toM > 59 ||
      (fromH === 24 && fromM !== 0) ||
      (toH === 24 && toM !== 0)
    ) {
      continue;
    }
    intervals.push({
      from: normalizeTime(fromH, fromM),
      to: normalizeTime(toH, toM),
    });
  }
  return intervals;
}

function isScheduleHeader(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    (lower.includes("гпв") || lower.includes("погодинних відключень")) &&
    DATE_IN_LINE_RE.test(line)
  );
}

function extractDate(line: string): string | null {
  const match = line.match(DATE_IN_LINE_RE);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return toIsoDate(day, month, year);
}

function extractNote(line: string): string | null {
  const updated = line.match(/\(\s*оновлено\s+([^)]+)\)/i);
  if (updated) return `оновлено ${updated[1].trim()}`;
  return null;
}

function parseQueuesFromBlock(block: string): Record<string, Interval[]> {
  const queues: Record<string, Interval[]> = {};
  QUEUE_LINE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = QUEUE_LINE_RE.exec(block)) !== null) {
    const id = `${match[1]}.${match[2]}`;
    const intervals = parseIntervals(match[3]);
    if (intervals.length > 0) {
      queues[id] = intervals;
    }
  }
  return queues;
}

/**
 * Parses HOE schedule page HTML into per-day queue intervals.
 * First occurrence of a date wins (page lists newest updates first).
 */
export function parseHoeSchedule(html: string): DaySchedule[] {
  const text = stripHtml(html);
  const cutoff = text.search(
    /Файли співставлення адрес|Перевірити чергу|Городоцький РЕМ/i,
  );
  const useful = cutoff === -1 ? text : text.slice(0, cutoff);
  const lines = useful.split("\n").map((l) => l.trim());

  const byDate = new Map<string, DaySchedule>();
  let currentDate: string | null = null;
  let currentNote: string | null = null;
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentDate) return;
    if (byDate.has(currentDate)) {
      currentDate = null;
      currentNote = null;
      currentLines = [];
      return;
    }
    const queues = parseQueuesFromBlock(currentLines.join("\n"));
    if (Object.keys(queues).length > 0) {
      byDate.set(currentDate, {
        date: currentDate,
        note: currentNote,
        queues,
      });
    }
    currentDate = null;
    currentNote = null;
    currentLines = [];
  };

  for (const line of lines) {
    if (!line || line === "---") {
      if (line === "---") flush();
      continue;
    }

    if (isScheduleHeader(line)) {
      flush();
      currentDate = extractDate(line);
      currentNote = extractNote(line);
      currentLines = [];
      continue;
    }

    if (currentDate) {
      currentLines.push(line);
    }
  }
  flush();

  return Array.from(byDate.values()).sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );
}

export { SOURCE_URL };
