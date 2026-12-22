import { describe, expect, it } from "vitest";
import { formatBytes, newestFirst, newId, recordingsSupported, totalBytes } from "./recordings";

describe("recordings helpers", () => {
  it("orders newest first without mutating the input", () => {
    const rows = [{ createdAt: "2026-12-01T10:00:00Z" }, { createdAt: "2026-12-03T10:00:00Z" }, { createdAt: "2026-12-02T10:00:00Z" }];
    expect(newestFirst(rows).map((r) => r.createdAt.slice(8, 10))).toEqual(["03", "02", "01"]);
    expect(rows[0]!.createdAt).toContain("12-01");
    expect(newestFirst([])).toEqual([]);
  });
  it("formats and totals sizes including boundaries", () => {
    expect(formatBytes(0)).toBe("1 KB");
    expect(formatBytes(400)).toBe("1 KB");
    expect(formatBytes(320_000)).toBe("320 KB");
    expect(formatBytes(1_000_000)).toBe("1.0 MB");
    expect(formatBytes(1_450_000)).toBe("1.4 MB");
    expect(totalBytes([])).toBe(0);
    expect(totalBytes([{ bytes: 100 }, { bytes: 250 }])).toBe(350);
  });
  it("generates distinct non-empty ids", () => {
    const ids = new Set(Array.from({ length: 20 }, () => newId()));
    expect(ids.size).toBe(20);
    for (const id of ids) expect(id).toMatch(/^[0-9a-z]+-[0-9a-z]+$/);
  });
  it("reports recordingsSupported as false when MediaRecorder or indexedDB is absent", () => {
    expect(recordingsSupported()).toBe(false);
  });
  it("reports recordingsSupported as true when both indexedDB and MediaRecorder exist", () => {
    const g = globalThis as Record<string, unknown>;
    const prevIdb = g.indexedDB;
    const prevMr = g.MediaRecorder;
    g.indexedDB = {};
    g.MediaRecorder = function MockMediaRecorder() {};
    try {
      expect(recordingsSupported()).toBe(true);
    } finally {
      if (prevIdb === undefined) delete g.indexedDB;
      else g.indexedDB = prevIdb;
      if (prevMr === undefined) delete g.MediaRecorder;
      else g.MediaRecorder = prevMr;
    }
  });
});
