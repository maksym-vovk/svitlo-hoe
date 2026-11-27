import { formatUkDate } from "@/lib/scheduleUtils";
import styles from "./DayCard.module.css";

type Props = {
  date: string;
  badge: "сьогодні" | "завтра";
};

export function DayPlaceholder({ date, badge }: Props) {
  return (
    <article
      className={styles.card}
      data-tomorrow={badge === "завтра" ? "true" : "false"}
    >
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>
            <span className={styles.date}>{formatUkDate(date)}</span>
            <span className={styles.badge}>{badge}</span>
          </h2>
        </div>
      </header>
      <p className={styles.empty}>Інформації ще немає</p>
    </article>
  );
}
