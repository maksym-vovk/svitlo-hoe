import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { join } from "node:path";
import { extractGpvPostPaths } from "@/lib/fetchHoeSchedule";
import { mergeScheduleSources } from "@/lib/mergeSchedules";
import { parseHoeSchedule } from "@/lib/parseHoeSchedule";
import { retainValidDays, validateSchedule } from "@/lib/validateSchedule";

const fixtures = join(process.cwd(), "lib/__fixtures__/hoe");

function readFixture(name: string): string {
  return readFileSync(join(fixtures, name), "utf8");
}

describe("parseHoeSchedule", () => {
  it("merges additional hours for queue 6.1", () => {
    const days = parseHoeSchedule(readFixture("page-with-additional-6-1.html"));
    assert.equal(days.length, 1);
    assert.equal(days[0].date, "2026-11-27");
    assert.equal(days[0].note, "оновлено 12:30");
    assert.deepEqual(days[0].queues["6.1"], [
      { from: "13:00", to: "17:00" },
      { from: "20:00", to: "22:00" },
    ]);
    assert.deepEqual(days[0].queues["2.1"], [
      { from: "08:00", to: "10:00" },
      { from: "14:00", to: "17:00" },
      { from: "20:00", to: "22:00" },
    ]);
    assert.equal(Object.keys(days[0].queues).length, 12);
  });

  it("parses a full day without partial overlay", () => {
    const days = parseHoeSchedule(readFixture("page-full-only.html"));
    assert.equal(days.length, 1);
    assert.equal(days[0].note, null);
    assert.deepEqual(days[0].queues["6.1"], [
      { from: "14:00", to: "17:00" },
      { from: "20:00", to: "22:00" },
    ]);
  });

  it("returns empty list for pages without schedules", () => {
    const days = parseHoeSchedule(readFixture("empty.html"));
    assert.deepEqual(days, []);
  });

  it("parses news post HTML the same way", () => {
    const days = parseHoeSchedule(readFixture("news-post-27.html"));
    assert.equal(days[0]?.date, "2026-11-27");
    assert.deepEqual(days[0]?.queues["6.1"], [
      { from: "13:00", to: "17:00" },
      { from: "20:00", to: "22:00" },
    ]);
  });

  it("keeps queues marked as no outages", () => {
    const days = parseHoeSchedule(readFixture("news-post-no-outages.html"));
    assert.equal(days.length, 1);
    assert.equal(days[0].date, "2026-12-26");
    assert.equal(Object.keys(days[0].queues).length, 12);
    assert.deepEqual(days[0].queues["1.1"], [{ from: "20:00", to: "22:00" }]);
    assert.deepEqual(days[0].queues["1.2"], []);
    assert.deepEqual(days[0].queues["3.1"], []);
    assert.deepEqual(days[0].queues["6.2"], []);
    assert.equal(validateSchedule(days, { requireDays: true }).ok, true);
  });
});

describe("validateSchedule", () => {
  it("accepts a normal parsed day", () => {
    const days = parseHoeSchedule(readFixture("page-with-additional-6-1.html"));
    assert.equal(validateSchedule(days, { requireDays: true }).ok, true);
  });

  it("rejects empty when days are required", () => {
    const result = validateSchedule([], { requireDays: true });
    assert.equal(result.ok, false);
  });

  it("rejects invalid intervals", () => {
    const result = validateSchedule([
      {
        date: "2026-11-27",
        note: null,
        queues: {
          "2.1": [{ from: "10:00", to: "09:00" }],
        },
      },
    ]);
    assert.equal(result.ok, false);
  });

  it("accepts empty intervals as a published no-outage queue", () => {
    const result = validateSchedule([
      {
        date: "2026-12-26",
        note: null,
        queues: {
          "1.1": [{ from: "20:00", to: "22:00" }],
          "1.2": [],
          "2.1": [{ from: "17:00", to: "20:00" }],
          "2.2": [{ from: "17:00", to: "20:00" }],
          "3.1": [],
          "3.2": [],
          "4.1": [],
          "4.2": [],
          "5.1": [{ from: "15:00", to: "17:00" }],
          "5.2": [{ from: "15:00", to: "17:00" }],
          "6.1": [],
          "6.2": [],
        },
      },
    ]);
    assert.equal(result.ok, true);
  });
});

describe("retainValidDays", () => {
  it("drops a broken historical day and keeps a valid one", () => {
    const valid = parseHoeSchedule(readFixture("page-full-only.html"));
    const broken: (typeof valid)[number] = {
      date: "2026-12-26",
      note: null,
      queues: {
        "1.1": [{ from: "20:00", to: "22:00" }],
        "2.1": [{ from: "17:00", to: "20:00" }],
        "2.2": [{ from: "17:00", to: "20:00" }],
        "5.1": [{ from: "15:00", to: "17:00" }],
        "5.2": [{ from: "15:00", to: "17:00" }],
      },
    };

    const retained = retainValidDays([...valid, broken]);
    assert.equal(retained.days.length, 1);
    assert.equal(retained.days[0].date, "2026-11-27");
    assert.equal(retained.dropped.length, 1);
    assert.match(retained.dropped[0], /2026-12-26/);
  });
});

describe("mergeScheduleSources", () => {
  it("keeps fullest base and merges partial queues", () => {
    const full = parseHoeSchedule(readFixture("page-full-only.html"));
    const partial = [
      {
        date: "2026-11-27",
        note: "оновлено 12:30",
        queues: {
          "6.1": [{ from: "13:00", to: "14:00" }],
        },
      },
    ];
    const merged = mergeScheduleSources([full, partial]);
    assert.deepEqual(merged[0].queues["6.1"], [
      { from: "13:00", to: "17:00" },
      { from: "20:00", to: "22:00" },
    ]);
    assert.equal(merged[0].note, "оновлено 12:30");
  });

  it("does not let a no-outage day hide a full current day", () => {
    const today = parseHoeSchedule(readFixture("page-full-only.html"));
    const older = parseHoeSchedule(readFixture("news-post-no-outages.html"));
    const merged = mergeScheduleSources([today, older]);
    const retained = retainValidDays(merged);
    assert.equal(validateSchedule(retained.days, { requireDays: true }).ok, true);
    assert.equal(retained.days.some((day) => day.date === "2026-11-27"), true);
    assert.equal(retained.days.some((day) => day.date === "2026-12-26"), true);
  });
});

describe("extractGpvPostPaths", () => {
  it("finds GPV links in news index markup", () => {
    const html = `
      <a href="/post/prognoz-gpv-na-27-listopada.html">a</a>
      <a href="/post/pogodinni-vidkljuchennja-na-25-listopada.html">b</a>
      <a href="/post/other.html">c</a>
      <a href="/post/prognoz-gpv-na-27-listopada.html">dup</a>
    `;
    assert.deepEqual(extractGpvPostPaths(html), [
      "/post/prognoz-gpv-na-27-listopada.html",
      "/post/pogodinni-vidkljuchennja-na-25-listopada.html",
    ]);
  });
});
