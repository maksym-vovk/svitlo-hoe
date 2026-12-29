"use client";

import type { DaySchedule } from "@/lib/types";
import { useKyivToday } from "@/lib/clientHooks";
import {
  addDaysIso,
  buildDaySegments,
  formatDuration,
  formatInterval,
  formatUkDate,
  minutesFromHhMm,
} from "@/lib/scheduleUtils";
import { Timeline } from "./Timeline";
import styles from "./DayCard.module.css";

type Props = {
  day: DaySchedule;
  queue: string;
  nowMinutes: number | null;
};

function isActiveSegment(
  from: string,
  to: string,
  nowMinutes: number | null,
): boolean {
  if (nowMinutes == null) return false;
  const start = minutesFromHhMm(from);
  const end = minutesFromHhMm(to);
  return nowMinutes >= start && nowMinutes < end;
}

export function DayCard({ day, queue, nowMinutes }: Props) {
  const todayIso = useKyivToday();
  const hasQueue = Object.prototype.hasOwnProperty.call(day.queues, queue);
  const intervals = hasQueue ? day.queues[queue] : [];
  const segments = buildDaySegments(intervals);
  const isToday = todayIso != null && day.date === todayIso;
  const isTomorrow =
    todayIso != null && day.date === addDaysIso(todayIso, 1);
  const marker = isToday ? nowMinutes : null;
  const badge = isToday ? "сьогодні" : isTomorrow ? "завтра" : null;

  return (
    <article
      className={styles.card}
      data-today={isToday ? "true" : "false"}
      data-tomorrow={isTomorrow ? "true" : "false"}
    >
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>
            <span className={styles.date}>{formatUkDate(day.date)}</span>
            {badge ? <span className={styles.badge}>{badge}</span> : null}
          </h2>
          {day.note ? <p className={styles.note}>{day.note}</p> : null}
        </div>
        <p className={styles.queue}>черга {queue}</p>
      </header>

      <Timeline
        intervals={intervals}
        nowMinutes={
          marker != null && marker >= 0 && marker < 24 * 60 ? marker : null
        }
      />

      {hasQueue ? (
        <ul className={styles.list}>
          {segments.map((segment) => {
            const active =
              isToday && isActiveSegment(segment.from, segment.to, marker);
            return (
              <li
                key={`${segment.kind}-${segment.from}-${segment.to}`}
                data-kind={segment.kind}
                data-active={active ? "true" : "false"}
                aria-current={active ? "true" : undefined}
              >
                <span className={styles.segmentMain}>
                  <span className={styles.kind}>
                    {segment.kind === "off" ? "Немає світла" : "Є світло"}
                    {active ? (
                      <span className={styles.nowBadge}>зараз</span>
                    ) : null}
                  </span>
                  <span className={styles.time}>{formatInterval(segment)}</span>
                </span>
                <span className={styles.duration}>
                  {formatDuration(segment.from, segment.to)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.empty}>Для цієї черги інтервалів немає</p>
      )}
    </article>
  );
}
