"use client";

import { useCallback, useSyncExternalStore } from "react";

export function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function subscribeKyivClock(onStoreChange: () => void): () => void {
  let intervalId = 0;
  let timeoutId = 0;

  const clear = () => {
    window.clearInterval(intervalId);
    window.clearTimeout(timeoutId);
  };

  const start = () => {
    clear();
    const msToNextMinute = 60_000 - (Date.now() % 60_000);
    timeoutId = window.setTimeout(() => {
      onStoreChange();
      intervalId = window.setInterval(onStoreChange, 60_000);
    }, msToNextMinute);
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

function getKyivNowMinutes(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function useKyivNowMinutes(): number | null {
  return useSyncExternalStore(
    subscribeKyivClock,
    getKyivNowMinutes,
    () => null,
  );
}

function getKyivToday(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function useKyivToday(): string | null {
  return useSyncExternalStore(subscribeKyivClock, getKyivToday, () => null);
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
