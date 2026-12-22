import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "../i18n";
import { offsetText } from "./offset";

afterEach(async () => {
  await setLanguage("en");
});

describe("offsetText", () => {
  it("returns In tune inside the default ±5 cent window", async () => {
    await setLanguage("en");
    expect(offsetText(0)).toBe("In tune");
    expect(offsetText(5)).toBe("In tune");
    expect(offsetText(-4.9)).toBe("In tune");
  });
  it("formats rounded sharp and flat cent offsets", async () => {
    await setLanguage("en");
    expect(offsetText(12.4)).toBe("12 cents sharp");
    expect(offsetText(-7.6)).toBe("8 cents flat");
  });
  it("respects a custom tolerance window", async () => {
    await setLanguage("en");
    expect(offsetText(8, 10)).toBe("In tune");
    expect(offsetText(-11, 10)).toBe("11 cents flat");
  });
  it("localises offsets when the language changes", async () => {
    await setLanguage("es");
    const sharpEs = offsetText(15);
    expect(sharpEs).toContain("15");
    expect(sharpEs).not.toBe("15 cents sharp");
  });
});
