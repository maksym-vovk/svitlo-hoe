export type Interval = {
  from: string; // HH:MM
  to: string; // HH:MM (24:00 allowed)
};

export type DaySchedule = {
  date: string; // YYYY-MM-DD
  note: string | null;
  queues: Record<string, Interval[]>;
};

export type ScheduleResponse = {
  days: DaySchedule[];
  fetchedAt: string;
  source: string;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
  error?: string;
};

export const QUEUES = [
  "1.1",
  "1.2",
  "2.1",
  "2.2",
  "3.1",
  "3.2",
  "4.1",
  "4.2",
  "5.1",
  "5.2",
  "6.1",
  "6.2",
] as const;

export type QueueId = (typeof QUEUES)[number];

export const DEFAULT_QUEUE: QueueId = "2.1";
export const QUEUE_STORAGE_KEY = "hoe-queue";
