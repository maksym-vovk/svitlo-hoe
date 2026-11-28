import type { DaySchedule, Interval } from "./types";

const KYIV_TZ = "Europe/Kyiv";

export type KyivDateTime = {
  date: string;
  hour: number;
  minute: number;
  second: number;
  minutes: number;
};

export type NextPowerEvent = {
  kind: "off" | "on";
  date: string;
  time: string;
};

export function getKyivDateTime(now = new Date()): KyivDateTime {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: KYIV_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
    second,
    minutes: hour * 60 + minute,
  };
}

export function minutesFromHhMm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToHhMm(total: number): string {
  if (total >= 24 * 60) return "24:00";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export type DaySegment = Interval & { kind: "on" | "off" };

/** Full day timeline: outage gaps filled with power-on segments (00:00–24:00). */
export function buildDaySegments(offIntervals: Interval[]): DaySegment[] {
  if (!offIntervals.length) {
    return [{ kind: "on", from: "00:00", to: "24:00" }];
  }

  const offs = [...offIntervals]
    .map((iv) => ({
      from: minutesFromHhMm(iv.from),
      to: minutesFromHhMm(iv.to),
    }))
    .filter((iv) => iv.to > iv.from)
    .sort((a, b) => a.from - b.from);

  const segments: DaySegment[] = [];
  let cursor = 0;

  for (const off of offs) {
    if (off.from > cursor) {
      segments.push({
        kind: "on",
        from: minutesToHhMm(cursor),
        to: minutesToHhMm(off.from),
      });
    }
    segments.push({
      kind: "off",
      from: minutesToHhMm(off.from),
      to: minutesToHhMm(off.to),
    });
    cursor = Math.max(cursor, off.to);
  }

  if (cursor < 24 * 60) {
    segments.push({
      kind: "on",
      from: minutesToHhMm(cursor),
      to: "24:00",
    });
  }

  return segments;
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

/** Only today and tomorrow, today first. */
export function filterTodayTomorrow(
  days: DaySchedule[],
  todayIso: string,
): { today?: DaySchedule; tomorrow?: DaySchedule; tomorrowIso: string } {
  const tomorrowIso = addDaysIso(todayIso, 1);
  return {
    today: findDay(days, todayIso),
    tomorrow: findDay(days, tomorrowIso),
    tomorrowIso,
  };
}

export function getNextPowerEvent(
  power: "on" | "off",
  today: DaySchedule | undefined,
  tomorrow: DaySchedule | undefined,
  queue: string,
  nowMinutes: number,
  todayIso: string,
): NextPowerEvent | null {
  const todayIntervals = today?.queues[queue] ?? [];
  const tomorrowIntervals = tomorrow?.queues[queue] ?? [];
  const tomorrowIso = addDaysIso(todayIso, 1);

  if (power === "off") {
    for (const iv of todayIntervals) {
      const from = minutesFromHhMm(iv.from);
      const to = minutesFromHhMm(iv.to);
      if (nowMinutes >= from && nowMinutes < to) {
        return { kind: "on", date: todayIso, time: iv.to === "24:00" ? "24:00" : iv.to };
      }
    }
    return null;
  }

  for (const iv of todayIntervals) {
    if (minutesFromHhMm(iv.from) > nowMinutes) {
      return { kind: "off", date: todayIso, time: iv.from };
    }
  }

  if (tomorrowIntervals.length > 0) {
    const first = [...tomorrowIntervals].sort(
      (a, b) => minutesFromHhMm(a.from) - minutesFromHhMm(b.from),
    )[0];
    return { kind: "off", date: tomorrowIso, time: first.from };
  }

  return null;
}

function dayOrdinal(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function minutesUntilKyiv(
  targetDate: string,
  targetHhMm: string,
  now: KyivDateTime,
): number {
  const targetTotal =
    dayOrdinal(targetDate) * (24 * 60) + minutesFromHhMm(targetHhMm);
  const nowTotal = dayOrdinal(now.date) * (24 * 60) + now.minutes;
  return Math.max(0, targetTotal - nowTotal);
}

/** e.g. "2 год 15 хв" or "45 хв" (no hours when under 1h). */
export function formatCountdown(totalMinutes: number): string {
  const total = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours > 0) {
    return minutes > 0
      ? `${hours} год\u00a0${minutes} хв`
      : `${hours} год`;
  }
  return `${minutes} хв`;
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
