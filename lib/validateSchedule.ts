import type { DaySchedule } from "@/lib/types";

export type ValidationResult =
  | { ok: true }
  | { ok: false; reason: string };

function minutesFrom(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

export function validateSchedule(
  days: DaySchedule[],
  options?: { requireDays?: boolean },
): ValidationResult {
  if (options?.requireDays && days.length === 0) {
    return { ok: false, reason: "Немає розпізнаних днів графіка" };
  }

  for (const day of days) {
    const queueIds = Object.keys(day.queues);
    if (queueIds.length === 0) {
      return { ok: false, reason: `Порожній день ${day.date}` };
    }

    // A "full" looking day should cover most queues.
    if (queueIds.length >= 3 && queueIds.length < 6) {
      return {
        ok: false,
        reason: `Підозріло мало черг на ${day.date} (${queueIds.length})`,
      };
    }

    for (const [queue, intervals] of Object.entries(day.queues)) {
      if (!intervals.length) {
        return { ok: false, reason: `Порожня черга ${queue} на ${day.date}` };
      }
      for (const iv of intervals) {
        const from = minutesFrom(iv.from);
        const to = minutesFrom(iv.to);
        if (Number.isNaN(from) || Number.isNaN(to) || to <= from) {
          return {
            ok: false,
            reason: `Невалідний інтервал ${iv.from}-${iv.to} (${queue}, ${day.date})`,
          };
        }
      }
    }
  }

  return { ok: true };
}
