import type { Interval } from "@/lib/types";
import { minutesFromHhMm } from "@/lib/scheduleUtils";
import styles from "./Timeline.module.css";

type Props = {
  intervals: Interval[];
  nowMinutes?: number | null;
};

export function Timeline({ intervals, nowMinutes = null }: Props) {
  return (
    <div className={styles.wrap} aria-hidden="true">
      <div className={styles.track}>
        {intervals.map((iv) => {
          const from = minutesFromHhMm(iv.from);
          const to = minutesFromHhMm(iv.to);
          const left = (from / (24 * 60)) * 100;
          const width = ((to - from) / (24 * 60)) * 100;
          return (
            <span
              key={`${iv.from}-${iv.to}`}
              className={styles.off}
              style={{ left: `${left}%`, width: `${Math.max(width, 0.4)}%` }}
            />
          );
        })}
        {nowMinutes != null && (
          <span
            className={styles.now}
            style={{ left: `${(nowMinutes / (24 * 60)) * 100}%` }}
          />
        )}
      </div>
      <div className={styles.hours}>
        <span>0</span>
        <span>6</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </div>
  );
}
