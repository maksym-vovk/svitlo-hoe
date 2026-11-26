import type { DaySchedule, Interval } from "./types";

const KYIV_TZ = "Europe/Kyiv";

export function minutesFromHhMm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

export function isOffAt(
  intervals: Interval[] | undefined,
  hour: number,
  minute: number,
): boolean {
  if (!intervals?.length) return false;
  const now = hour * 60 + minute;
  return intervals.some((iv) => {
    const from = minutesFromHhMm(iv.from);
    const to = minutesFromHhMm(iv.to);
    return now >= from && now < to;
  });
}

export function findDay(
  days: DaySchedule[],
  isoDate: string,
): DaySchedule | undefined {
  return days.find((d) => d.date === isoDate);
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Today first, then upcoming (tomorrow next), then past. */
export function sortDaysForDisplay(
  days: DaySchedule[],
  todayIso: string | null,
): DaySchedule[] {
  if (!todayIso) return days;
  return [...days].sort((a, b) => {
    const rank = (date: string): [number, string] => {
      if (date === todayIso) return [0, date];
      if (date > todayIso) return [1, date];
      return [2, date];
    };
    const [ra, da] = rank(a.date);
    const [rb, db] = rank(b.date);
    if (ra !== rb) return ra - rb;
    if (ra === 2) return db.localeCompare(da);
    return da.localeCompare(db);
  });
}

export function formatUkDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = new Intl.DateTimeFormat("uk-UA", {
    weekday: "long",
  }).format(date);
  const dayMonth = new Intl.DateTimeFormat("uk-UA", {
    day: "numeric",
    month: "long",
  })
    .format(date)
    .replace(/ /g, "\u00a0");
  return `${weekday}, ${dayMonth}`;
}

export function formatInterval(iv: Interval): string {
  return `${iv.from}\u2013${iv.to}`;
}

export function formatDuration(from: string, to: string): string {
  const minutes = minutesFromHhMm(to) - minutesFromHhMm(from);
  if (minutes <= 0) return "—";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours} год ${mins} хв`;
  if (hours > 0) return `${hours} год`;
  return `${mins} хв`;
}

export function formatFetchedAt(iso: string): string {
  const value = new Date(iso);
  const dayMonth = new Intl.DateTimeFormat("uk-UA", {
    timeZone: KYIV_TZ,
    day: "numeric",
    month: "long",
  })
    .format(value)
    .replace(/ /g, "\u00a0");
  const time = new Intl.DateTimeFormat("uk-UA", {
    timeZone: KYIV_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
  return `${dayMonth} о ${time}`;
}
