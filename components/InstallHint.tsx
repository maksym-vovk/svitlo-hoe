"use client";

import { useSyncExternalStore } from "react";
import { useIsClient } from "@/lib/clientHooks";
import styles from "./InstallHint.module.css";

const DISMISS_KEY = "hoe-install-dismissed";
const DISMISS_EVENT = "hoe-install-dismiss";

function subscribeDismiss(onChange: () => void): () => void {
  const handler = () => onChange();
  window.addEventListener(DISMISS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(DISMISS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function InstallHint() {
  const isClient = useIsClient();
  const dismissed = useSyncExternalStore(
    subscribeDismiss,
    () => localStorage.getItem(DISMISS_KEY) === "1",
    () => true,
  );

  if (!isClient || dismissed) return null;

  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone));

  if (standalone) return null;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  return (
    <aside className={styles.hint} role="note">
      <div>
        <strong>Додати на головний екран</strong>
        <p>
          {isIOS
            ? "У Safari натисніть «Поділитися», потім «На початковий екран»."
            : "У меню браузера оберіть «Додати на головний екран» / «Install app»."}
        </p>
      </div>
      <button
        type="button"
        className={styles.close}
        aria-label="Закрити підказку"
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, "1");
          window.dispatchEvent(new Event(DISMISS_EVENT));
        }}
      >
        ×
      </button>
    </aside>
  );
}
