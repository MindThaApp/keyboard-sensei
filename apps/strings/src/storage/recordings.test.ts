import { describe, expect, it } from "vitest";
import { formatBytes, newestFirst, totalBytes } from "./recordings";

describe("recordings helpers", () => {
  it("orders newest first without mutating the input", () => {
    const rows = [{ createdAt: "2026-12-01T10:00:00Z" }, { createdAt: "2026-12-03T10:00:00Z" }, { createdAt: "2026-12-02T10:00:00Z" }];
    expect(newestFirst(rows).map((r) => r.createdAt.slice(8, 10))).toEqual(["03", "02", "01"]);
    expect(rows[0]!.createdAt).toContain("12-01");
  });
  it("formats and totals sizes", () => {
    expect(formatBytes(320_000)).toBe("320 KB");
    expect(formatBytes(1_450_000)).toBe("1.4 MB");
    expect(totalBytes([{ bytes: 100 }, { bytes: 250 }])).toBe(350);
  });
});
