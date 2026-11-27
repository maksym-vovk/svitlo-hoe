import { mergeIntervals } from "@/lib/parseHoeSchedule";
import type { DaySchedule, Interval } from "@/lib/types";

function cloneQueues(
  queues: Record<string, Interval[]>,
): Record<string, Interval[]> {
  const out: Record<string, Interval[]> = {};
  for (const [id, intervals] of Object.entries(queues)) {
    out[id] = intervals.map((iv) => ({ ...iv }));
  }
  return out;
}

function queueCount(day: DaySchedule): number {
  return Object.keys(day.queues).length;
}

/**
 * Merge schedules from multiple sources for the same dates.
 * Fullest day wins as base; smaller/partial versions merge or overlay queues.
 */
export function mergeScheduleSources(sources: DaySchedule[][]): DaySchedule[] {
  const byDate = new Map<string, DaySchedule[]>();

  for (const source of sources) {
    for (const day of source) {
      const list = byDate.get(day.date) ?? [];
      list.push(day);
      byDate.set(day.date, list);
    }
  }

  const result: DaySchedule[] = [];

  for (const [date, versions] of byDate) {
    const base = versions.reduce((best, day) =>
      queueCount(day) >= queueCount(best) ? day : best,
    );

    const queues = cloneQueues(base.queues);
    let note = base.note;

    for (const version of versions) {
      if (version === base) continue;
      if (version.note) note = version.note;

      const partial = queueCount(version) < 6;
      for (const [id, intervals] of Object.entries(version.queues)) {
        if (!queues[id]) {
          queues[id] = intervals.map((iv) => ({ ...iv }));
        } else if (partial) {
          queues[id] = mergeIntervals(queues[id], intervals);
        }
      }
    }

    result.push({ date, note, queues });
  }

  return result.sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );
}
