import { describe, expect, it } from "vitest";
import { enabledPacks, lessons } from "./content.js";

describe("course packs", () => {
  it("defaults to piano only", () => {
    expect([...enabledPacks(undefined)]).toEqual(["piano"]);
  });
  it("parses a list", () => {
    expect([...enabledPacks("piano, guitar,violin")]).toEqual(["piano", "guitar", "violin"]);
  });
  it("serves no guitar or violin lesson unless asked for", () => {
    if (enabledPacks().has("guitar") || enabledPacks().has("violin")) return;
    expect(lessons.some((lesson) => lesson.instrument === "guitar" || lesson.instrument === "violin")).toBe(false);
  });
});
