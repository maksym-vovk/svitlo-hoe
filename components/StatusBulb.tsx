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
    <div
      className={styles.wrap}
      data-state={state}
      aria-hidden="true"
      title={label}
    >
      <svg
        className={styles.bulb}
        viewBox="0 0 64 64"
        width="42"
        height="42"
        role="img"
      >
        <defs>
          <radialGradient id="bulbGlow" cx="50%" cy="38%" r="42%">
            <stop offset="0%" stopColor="#fff3c4" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#f5c542" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#f5c542" stopOpacity="0" />
          </radialGradient>
        </defs>

        {state === "on" ? (
          <circle cx="32" cy="24" r="20" fill="url(#bulbGlow)" />
        ) : null}

        <path
          className={styles.glass}
          d="M32 8c-8.3 0-15 6.6-15 14.7 0 5.2 2.7 9.7 6.7 12.5V40c0 1.5 1.2 2.7 2.7 2.7h11.2c1.5 0 2.7-1.2 2.7-2.7v-4.8c4-2.8 6.7-7.3 6.7-12.5C47 14.6 40.3 8 32 8z"
        />
        <path
          className={styles.filament}
          d="M27.5 24c1.9 2.1 3 3.7 4.5 6.4 1.5-2.7 2.6-4.3 4.5-6.4"
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect
          className={styles.base}
          x="25"
          y="43"
          width="14"
          height="2.8"
          rx="0.9"
        />
        <rect
          className={styles.base}
          x="26.2"
          y="46.6"
          width="11.6"
          height="2.8"
          rx="0.9"
        />
        <rect
          className={styles.base}
          x="27.5"
          y="50.2"
          width="9"
          height="3.2"
          rx="1.1"
        />
      </svg>
    </div>
  );
}
