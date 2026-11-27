"use client";

import { useCallback, useSyncExternalStore } from "react";
import { getKyivDateTime, type KyivDateTime } from "@/lib/scheduleUtils";

export function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function subscribeSecondClock(onStoreChange: () => void): () => void {
  let intervalId = 0;
  let timeoutId = 0;

  const clear = () => {
    window.clearInterval(intervalId);
    window.clearTimeout(timeoutId);
  };

  const start = () => {
    clear();
    const msToNextSecond = 1000 - (Date.now() % 1000);
    timeoutId = window.setTimeout(() => {
      onStoreChange();
      intervalId = window.setInterval(onStoreChange, 1000);
    }, msToNextSecond);
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      onStoreChange();
      start();
    }
  };

  start();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clear();
    document.removeEventListener("visibilitychange", onVisible);
  };
}

function readKyivNow(): KyivDateTime {
  return getKyivDateTime(new Date());
}

export function useKyivNow(): KyivDateTime | null {
  return useSyncExternalStore(subscribeSecondClock, readKyivNow, () => null);
}

export function useKyivNowMinutes(): number | null {
  const now = useKyivNow();
  return now?.minutes ?? null;
}

export function useKyivToday(): string | null {
  const now = useKyivNow();
  return now?.date ?? null;
}

const QUEUE_EVENT = "hoe-queue-change";

export function useStoredQueue(
  key: string,
  fallback: string,
  isValid: (value: string) => boolean,
): [string, (value: string) => void] {
  const stored = useSyncExternalStore(
    (onChange) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === key) onChange();
      };
      const onCustom = () => onChange();
      window.addEventListener("storage", onStorage);
      window.addEventListener(QUEUE_EVENT, onCustom);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(QUEUE_EVENT, onCustom);
      };
    },
    () => localStorage.getItem(key),
    () => null,
  );

  const value = stored && isValid(stored) ? stored : fallback;

  const setValue = useCallback(
    (next: string) => {
      localStorage.setItem(key, next);
      window.dispatchEvent(new Event(QUEUE_EVENT));
    },
    [key],
  );

  return [value, setValue];
}
