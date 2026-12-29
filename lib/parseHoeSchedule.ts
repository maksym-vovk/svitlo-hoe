import type { DaySchedule, Interval } from "./types";

const SOURCE_URL = "https://hoe.com.ua/page/pogodinni-vidkljuchennja";

const UK_MONTHS: Record<string, number> = {
  січня: 1,
  лютого: 2,
  березня: 3,
  квітня: 4,
  травня: 5,
  червня: 6,
  липня: 7,
  серпня: 8,
  вересня: 9,
  жовтня: 10,
  листопада: 11,
  грудня: 12,
};

const UK_MONTH_PATTERN = Object.keys(UK_MONTHS).join("|");
const DATE_DOT_RE = /(\d{1,2})\.(\d{1,2})\.(\d{4})/;
const DATE_UK_RE = new RegExp(
  `(\\d{1,2})\\s+(${UK_MONTH_PATTERN})(?:\\s+(\\d{4}))?`,
  "i",
);
// HOE sometimes writes "Підчерга 5.1." (trailing dot) before the dash.
// Capture until the next queue so "вимкнень немає" is kept as a real queue.
const QUEUE_LINE_RE =
  /Підчерга\s+(\d)\.(\d)\.?\s*[–—\-]\s*([\s\S]*?)(?=\s*Підчерга\s+\d\.\d|$)/gi;
const INTERVAL_RE = /(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/g;
const NO_OUTAGE_RE =
  /(?:вимкнень|відключень)\s+немає|немає\s+(?:вимкнень|відключень)/i;

type RawBlock = {
  index: number;
  date: string;
  note: string | null;
  queues: Record<string, Interval[]>;
  additional: boolean;
};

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

function inferDefaultYear(text: string): number {
  const years: number[] = [];
  const re = /(\d{1,2})\.(\d{1,2})\.(\d{4})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    years.push(Number(match[3]));
  }
  if (years.length > 0) return years[0];
  return new Date().getFullYear();
}

function extractDate(line: string, defaultYear: number): string | null {
  const dotted = line.match(DATE_DOT_RE);
  if (dotted) {
    const day = Number(dotted[1]);
    const month = Number(dotted[2]);
    const year = Number(dotted[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return toIsoDate(day, month, year);
    }
  }

  const uk = line.match(DATE_UK_RE);
  if (uk) {
    const day = Number(uk[1]);
    const month = UK_MONTHS[uk[2].toLowerCase()];
    const year = uk[3] ? Number(uk[3]) : defaultYear;
    if (month && day >= 1 && day <= 31) {
      return toIsoDate(day, month, year);
    }
  }

  return null;
}

function isScheduleHeader(line: string): boolean {
  const lower = line.toLowerCase();
  const hasGpv =
    lower.includes("гпв") || lower.includes("погодинних відключень");
  if (!hasGpv) return false;
  return DATE_DOT_RE.test(line) || DATE_UK_RE.test(line);
}

function extractNote(line: string): string | null {
  const updated = line.match(/\(\s*оновлено\s*,?\s*([^)]+)\)/i);
  if (updated) return `оновлено ${updated[1].trim()}`;
  return null;
}

function parseQueuesFromBlock(block: string): Record<string, Interval[]> {
  const queues: Record<string, Interval[]> = {};
  QUEUE_LINE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = QUEUE_LINE_RE.exec(block)) !== null) {
    const id = `${match[1]}.${match[2]}`;
    const raw = match[3];
    const intervals = parseIntervals(raw);
    if (intervals.length > 0) {
      queues[id] = intervals;
    } else if (NO_OUTAGE_RE.test(raw)) {
      queues[id] = [];
    }
  }
  return queues;
}

function minutesFrom(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

export function mergeIntervals(a: Interval[], b: Interval[]): Interval[] {
  const all = [...a, ...b].sort(
    (x, y) => minutesFrom(x.from) - minutesFrom(y.from),
  );
  const merged: Interval[] = [];
  for (const iv of all) {
    const last = merged[merged.length - 1];
    if (!last) {
      merged.push({ ...iv });
      continue;
    }
    if (minutesFrom(iv.from) <= minutesFrom(last.to)) {
      if (minutesFrom(iv.to) > minutesFrom(last.to)) {
        last.to = iv.to;
      }
    } else {
      merged.push({ ...iv });
    }
  }
  return merged;
}

/**
 * A full daily GPV lists all 12 subgroups (1.1–6.2).
 * "Додаткові години" patches often touch 4–6 queues and must NOT be
 * treated as the base day (that previously dropped missing queues).
 */
function isFullSchedule(queues: Record<string, Interval[]>): boolean {
  return Object.keys(queues).length >= 10;
}

function pickBaseBlock(dateBlocks: RawBlock[]): RawBlock | undefined {
  const fullMain = dateBlocks.filter(
    (b) => isFullSchedule(b.queues) && !b.additional,
  );
  if (fullMain.length > 0) {
    // Prefer the richest full schedule; ties → first on page (newest).
    return [...fullMain].sort(
      (a, b) =>
        Object.keys(b.queues).length - Object.keys(a.queues).length ||
        a.index - b.index,
    )[0];
  }
  const fullAny = dateBlocks.filter((b) => isFullSchedule(b.queues));
  return fullAny[0] ?? dateBlocks[0];
}

/**
 * Parses HOE schedule page HTML into per-day queue intervals.
 * Full day schedules are the base; newer partial / "додаткові години"
 * blocks overlay or merge on top.
 */
export function parseHoeSchedule(html: string): DaySchedule[] {
  const text = stripHtml(html);
  const defaultYear = inferDefaultYear(text);
  const cutoff = text.search(
    /Файли співставлення адрес|Перевірити чергу|Городоцький РЕМ/i,
  );
  const useful = cutoff === -1 ? text : text.slice(0, cutoff);
  const lines = useful.split("\n").map((l) => l.trim());

  const blocks: RawBlock[] = [];
  let currentDate: string | null = null;
  let currentNote: string | null = null;
  let currentAdditional = false;
  let currentLines: string[] = [];
  let blockIndex = 0;

  const flush = () => {
    if (!currentDate) return;
    const body = currentLines.join("\n");
    const queues = parseQueuesFromBlock(body);
    if (Object.keys(queues).length > 0) {
      blocks.push({
        index: blockIndex++,
        date: currentDate,
        note: currentNote,
        queues,
        additional: currentAdditional || /додатков/i.test(body),
      });
    }
    currentDate = null;
    currentNote = null;
    currentAdditional = false;
    currentLines = [];
  };

  for (const line of lines) {
    if (!line || line === "---") {
      if (line === "---") flush();
      continue;
    }

    if (isScheduleHeader(line)) {
      flush();
      currentDate = extractDate(line, defaultYear);
      currentNote = extractNote(line);
      currentAdditional = /додатков/i.test(line);
      currentLines = [];
      continue;
    }

    if (currentDate) {
      if (/додатков/i.test(line)) currentAdditional = true;
      currentLines.push(line);
    }
  }
  flush();

  const dates = [...new Set(blocks.map((b) => b.date))];
  const result: DaySchedule[] = [];

  for (const date of dates) {
    const dateBlocks = blocks.filter((b) => b.date === date);
    const base = pickBaseBlock(dateBlocks);
    if (!base) continue;

    const queues: Record<string, Interval[]> = {};
    for (const [id, intervals] of Object.entries(base.queues)) {
      queues[id] = intervals.map((iv) => ({ ...iv }));
    }

    // Newer patches are above the base on the page (smaller index).
    const newerPatches = dateBlocks
      .filter((b) => b.index < base.index)
      .sort((a, b) => b.index - a.index); // older patch first, newest last

    let note = base.note;
    for (const patch of newerPatches) {
      if (patch.note) note = patch.note;
      const patchIsPartial =
        patch.additional || !isFullSchedule(patch.queues);
      for (const [id, intervals] of Object.entries(patch.queues)) {
        if (patchIsPartial) {
          queues[id] = queues[id]
            ? mergeIntervals(queues[id], intervals)
            : intervals.map((iv) => ({ ...iv }));
        } else {
          queues[id] = intervals.map((iv) => ({ ...iv }));
        }
      }
    }

    // If the newest block overall has a note, prefer it.
    if (dateBlocks[0]?.note) note = dateBlocks[0].note;

    result.push({ date, note, queues });
  }

  return result.sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );
}

export { SOURCE_URL };
