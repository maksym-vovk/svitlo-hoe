import styles from "./StatusBulb.module.css";

type Props = {
  state: "on" | "off" | "unknown" | "loading";
};

export function StatusBulb({ state }: Props) {
  const label =
    state === "on"
      ? "Світло є"
      : state === "off"
        ? "Світла немає"
        : state === "loading"
          ? "Завантаження"
          : "Статус невідомий";

  return (
    <div className={styles.wrap} data-state={state} aria-hidden="true" title={label}>
      <svg
        className={styles.bulb}
        viewBox="14 5 36 53"
        width="36"
        height="52"
        role="img"
      >
        <defs>
          <radialGradient id="bulbGlow" cx="50%" cy="42%" r="48%">
            <stop offset="0%" stopColor="#ffe9a8" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#f5c542" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f5c542" stopOpacity="0" />
          </radialGradient>
        </defs>

        {state === "on" ? (
          <circle className={styles.glow} cx="32" cy="26" r="16" fill="url(#bulbGlow)" />
        ) : null}

        <path
          className={styles.glass}
          d="M32 6c-9.4 0-17 7.4-17 16.5 0 5.8 3 10.9 7.5 14.1V42c0 1.7 1.3 3 3 3h11c1.7 0 3-1.3 3-3v-5.4c4.5-3.2 7.5-8.3 7.5-14.1C49 13.4 41.4 6 32 6z"
        />
        <path
          className={styles.filament}
          d="M27 24c2.2 2.4 3.4 4.2 5 7.2 1.6-3 2.8-4.8 5-7.2"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect className={styles.base} x="24" y="45" width="16" height="3.2" rx="1" />
        <rect className={styles.base} x="25.5" y="49" width="13" height="3.2" rx="1" />
        <rect className={styles.base} x="27" y="53" width="10" height="3.5" rx="1.2" />
      </svg>
    </div>
  );
}
