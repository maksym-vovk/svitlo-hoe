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

type Listener = () => void;

let cachedNow: KyivDateTime | null = null;
let intervalId = 0;
let timeoutId = 0;
const listeners = new Set<Listener>();

function readCachedNow(): KyivDateTime {
  const next = getKyivDateTime(new Date());
  if (
    cachedNow &&
    cachedNow.date === next.date &&
    cachedNow.hour === next.hour &&
    cachedNow.minute === next.minute
  ) {
    return cachedNow;
  }
  cachedNow = next;
  return cachedNow;
}

function emit() {
  readCachedNow();
  for (const listener of listeners) listener();
}

function clearClock() {
  window.clearInterval(intervalId);
  window.clearTimeout(timeoutId);
  intervalId = 0;
  timeoutId = 0;
}

function startClock() {
  clearClock();
  const msToNextMinute = 60_000 - (Date.now() % 60_000);
  timeoutId = window.setTimeout(() => {
    emit();
    intervalId = window.setInterval(emit, 60_000);
  }, msToNextMinute);
}

function onVisibility() {
  if (document.visibilityState === "visible") {
    emit();
    startClock();
  }
}

function subscribeMinuteClock(onStoreChange: Listener): () => void {
  const wasEmpty = listeners.size === 0;
  listeners.add(onStoreChange);

  if (wasEmpty) {
    readCachedNow();
    startClock();
    document.addEventListener("visibilitychange", onVisibility);
  }

  return () => {
    listeners.delete(onStoreChange);
    if (listeners.size === 0) {
      clearClock();
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}

function getServerSnapshot(): KyivDateTime | null {
  return null;
}

export function useKyivNow(): KyivDateTime | null {
  return useSyncExternalStore(
    subscribeMinuteClock,
    readCachedNow,
    getServerSnapshot,
  );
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
