"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DayCard } from "@/components/DayCard";
import { InstallHint } from "@/components/InstallHint";
import {
  useKyivNowMinutes,
  useKyivToday,
  useStoredQueue,
} from "@/lib/clientHooks";
import {
  findDay,
  formatFetchedAt,
  isOffAt,
  sortDaysForDisplay,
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
  const kyivNowMinutes = useKyivNowMinutes();
  const todayIso = useKyivToday();

  const [data, setData] = useState<ScheduleResponse | null>(null);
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
      setData(json);
      setLoading(false);
      if (json.error) {
        setJustUpdated(false);
        setError(`Показано кеш: ${json.error}`);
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
      void load(false);
    }, 0);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void load(false);
      }
    };
    const onFocus = () => {
      void load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load(false);
      }
    }, POLL_MS);

    return () => {
      window.clearTimeout(initial);
      if (updatedTimer.current) window.clearTimeout(updatedTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(poll);
    };
  }, [load]);

  const today = todayIso ? findDay(data?.days ?? [], todayIso) : undefined;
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
          ) : data?.fetchedAt ? (
            <>
              Оновлено {formatFetchedAt(data.fetchedAt)}
              {data.cached ? (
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

      <section className={styles.status} data-state={power} aria-live="polite">
        {power === "off" && (
          <>
            <strong>Зараз світла немає</strong>
            <span>За графіком черги {queue}</span>
          </>
        )}
        {power === "on" && (
          <>
            <strong>Зараз світло є</strong>
            <span>За графіком черги {queue}</span>
          </>
        )}
        {power === "unknown" && (
          <>
            <strong>Статус невідомий</strong>
            <span>
              {today
                ? `Немає даних для черги ${queue} на сьогодні`
                : "Графік на сьогодні ще не опублікований"}
            </span>
          </>
        )}
      </section>

      {error ? <p className={styles.error}>{error}</p> : null}

      <section className={styles.days}>
        {loading && !data ? (
          <p className={styles.muted}>Завантаження графіка…</p>
        ) : null}
        {!loading && data && data.days.length === 0 ? (
          <p className={styles.muted}>
            На сторінці HOE зараз немає текстових графіків.
          </p>
        ) : null}
        {sortDaysForDisplay(data?.days ?? [], todayIso).map((day) => (
          <DayCard
            key={day.date}
            day={day}
            queue={queue}
            nowMinutes={kyivNowMinutes}
          />
        ))}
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
