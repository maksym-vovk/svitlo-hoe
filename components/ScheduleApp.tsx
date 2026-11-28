"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DayCard } from "@/components/DayCard";
import { DayPlaceholder } from "@/components/DayPlaceholder";
import { InstallHint } from "@/components/InstallHint";
import { StatusBulb } from "@/components/StatusBulb";
import { useKyivNow, useStoredQueue } from "@/lib/clientHooks";
import {
  filterTodayTomorrow,
  formatCountdown,
  formatFetchedAt,
  getNextPowerEvent,
  isOffAt,
  minutesUntilKyiv,
} from "@/lib/scheduleUtils";
import {
  DEFAULT_QUEUE,
  QUEUES,
  QUEUE_STORAGE_KEY,
  type QueueId,
  type ScheduleResponse,
} from "@/lib/types";
import styles from "./ScheduleApp.module.css";

const POLL_MS = 10 * 60 * 1000;
const SOURCE_URL = "https://hoe.com.ua/page/pogodinni-vidkljuchennja";

function isQueueId(value: string): value is QueueId {
  return (QUEUES as readonly string[]).includes(value);
}

export function ScheduleApp() {
  const [queueValue, setQueueValue] = useStoredQueue(
    QUEUE_STORAGE_KEY,
    DEFAULT_QUEUE,
    isQueueId,
  );
  const queue = isQueueId(queueValue) ? queueValue : DEFAULT_QUEUE;
  const kyivNow = useKyivNow();
  const todayIso = kyivNow?.date ?? null;
  const kyivNowMinutes = kyivNow?.minutes ?? null;

  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const inFlight = useRef(false);
  const updatedTimer = useRef<number | null>(null);

  const load = useCallback(async (force = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/schedule${force ? "?force=1" : ""}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as ScheduleResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Помилка завантаження");
      }
      const checked = new Date().toISOString();
      setData(json);
      setCheckedAt(checked);
      setLoading(false);
      if (json.error || json.stale) {
        setJustUpdated(false);
        setError(
          json.error
            ? `Показано збережені дані: ${json.error}`
            : "Дані можуть бути застарілими",
        );
      } else if (json.warning) {
        setJustUpdated(true);
        setError(`Часткове завантаження: ${json.warning}`);
        if (updatedTimer.current) window.clearTimeout(updatedTimer.current);
        updatedTimer.current = window.setTimeout(
          () => setJustUpdated(false),
          2500,
        );
      } else {
        setJustUpdated(true);
        if (updatedTimer.current) window.clearTimeout(updatedTimer.current);
        updatedTimer.current = window.setTimeout(
          () => setJustUpdated(false),
          2500,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка завантаження");
      setLoading(false);
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void load(true);
    }, 0);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void load(true);
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load(false);
      }
    }, POLL_MS);

    return () => {
      window.clearTimeout(initial);
      if (updatedTimer.current) window.clearTimeout(updatedTimer.current);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(poll);
    };
  }, [load]);

  const windowDays = todayIso
    ? filterTodayTomorrow(data?.days ?? [], todayIso)
    : null;
  const today = windowDays?.today;
  const tomorrow = windowDays?.tomorrow;

  let power: "on" | "off" | "unknown" = "unknown";
  if (kyivNowMinutes != null && today?.queues[queue]) {
    power = isOffAt(
      today.queues[queue],
      Math.floor(kyivNowMinutes / 60),
      kyivNowMinutes % 60,
    )
      ? "off"
      : "on";
  }

  const nextEvent =
    power !== "unknown" && todayIso && kyivNowMinutes != null
      ? getNextPowerEvent(
          power,
          today,
          tomorrow,
          queue,
          kyivNowMinutes,
          todayIso,
        )
      : null;

  const countdownMinutes =
    nextEvent && kyivNow
      ? minutesUntilKyiv(nextEvent.date, nextEvent.time, kyivNow)
      : null;

  return (
    <div className={styles.app}>
      <header className={styles.hero}>
        <h1 className={styles.heading}>Відключення світла</h1>
      </header>

      <InstallHint />

      <section className={styles.controls}>
        <label className={styles.label} htmlFor="queue">
          Черга
        </label>
        <div className={styles.row}>
          <select
            id="queue"
            className={styles.select}
            value={queue}
            onChange={(e) => {
              const value = e.target.value;
              if (isQueueId(value)) setQueueValue(value);
            }}
          >
            {QUEUES.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={styles.refresh}
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-busy={refreshing}
          >
            {refreshing ? "Оновлення…" : "Оновити"}
          </button>
        </div>
        <p
          className={`${styles.updatedAt} ${justUpdated ? styles.updatedFlash : ""}`}
          aria-live="polite"
        >
          {refreshing ? (
            "Оновлення…"
          ) : checkedAt ? (
            <>
              Оновлено {formatFetchedAt(checkedAt)}
              {data?.cached ? (
                <span className={styles.updatedMeta}> · з кешу</span>
              ) : null}
              {justUpdated ? (
                <span className={styles.updatedMeta}> · готово</span>
              ) : null}
            </>
          ) : (
            "Ще не оновлено"
          )}
        </p>
      </section>

      <section
        className={styles.status}
        data-state={loading && !data ? "loading" : power}
        aria-live="polite"
        aria-busy={loading && !data}
      >
        <div className={styles.statusText}>
          {loading && !data ? (
            <>
              <strong>Завантаження…</strong>
              <span>Отримую графік з hoe.com.ua</span>
            </>
          ) : power === "off" ? (
            <>
              <strong>Зараз світла немає</strong>
              {countdownMinutes != null && nextEvent ? (
                <span>
                  Увімкнення через {formatCountdown(countdownMinutes)}
                  <span className={styles.statusTime}>
                    {" "}
                    · о {nextEvent.time === "24:00" ? "00:00" : nextEvent.time}
                  </span>
                </span>
              ) : (
                <span>За графіком черги {queue}</span>
              )}
            </>
          ) : power === "on" ? (
            <>
              <strong>Зараз світло є</strong>
              {countdownMinutes != null && nextEvent ? (
                <span>
                  Відключення через {formatCountdown(countdownMinutes)}
                  <span className={styles.statusTime}>
                    {" "}
                    · о {nextEvent.time}
                  </span>
                </span>
              ) : (
                <span>
                  {tomorrow
                    ? `Немає наступних відключень у відомому графіку`
                    : `Наступне відключення — коли з’явиться графік на завтра`}
                </span>
              )}
            </>
          ) : (
            <>
              <strong>Статус невідомий</strong>
              <span>
                {today
                  ? `Немає даних для черги ${queue} на сьогодні`
                  : "Графік на сьогодні ще не опублікований"}
              </span>
            </>
          )}
        </div>
        <StatusBulb state={loading && !data ? "loading" : power} />
      </section>

      {error ? (
        <p
          className={
            data?.stale || data?.error ? styles.error : styles.notice
          }
        >
          {error}
          {data?.stale ? (
            <>
              {" "}
              Перевірте також{" "}
              <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                hoe.com.ua
              </a>
              .
            </>
          ) : null}
        </p>
      ) : null}

      <section className={styles.days}>
        {loading && !data ? (
          <p className={styles.muted}>Завантаження графіка…</p>
        ) : null}

        {!loading && todayIso && windowDays ? (
          <>
            {today ? (
              <DayCard
                day={today}
                queue={queue}
                nowMinutes={kyivNowMinutes}
              />
            ) : (
              <DayPlaceholder date={todayIso} badge="сьогодні" />
            )}
            {tomorrow ? (
              <DayCard
                day={tomorrow}
                queue={queue}
                nowMinutes={kyivNowMinutes}
              />
            ) : (
              <DayPlaceholder
                date={windowDays.tomorrowIso}
                badge="завтра"
              />
            )}
          </>
        ) : null}
      </section>

      <footer className={styles.footer}>
        <p>
          Джерело:{" "}
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
            hoe.com.ua
          </a>
        </p>
        <p className={styles.author}>Автор: Maksym Vovk</p>
      </footer>
    </div>
  );
}
