import { Suspense } from "react";
import { ScheduleApp } from "@/components/ScheduleApp";

export default function Home() {
  return (
    <Suspense fallback={<main style={{ padding: "1.25rem" }}>Завантаження…</main>}>
      <ScheduleApp />
    </Suspense>
  );
}
