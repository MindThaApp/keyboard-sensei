import { describe, expect, it } from "vitest";
import { isRtl, resolveLanguage, setLanguage, t, LANGUAGES } from "./index";
import en from "./locales/en.json";

describe("i18n", () => {
  it("lists 20 languages", () => expect(LANGUAGES).toHaveLength(20));
  it("resolves device languages", () => {
    expect(resolveLanguage("auto", ["pt-BR", "en"])).toBe("pt");
    expect(resolveLanguage("auto", ["xx"])).toBe("en");
    expect(resolveLanguage("ko")).toBe("ko");
  });
  it("marks Arabic and Urdu right-to-left", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("ur")).toBe(true);
    expect(isRtl("de")).toBe(false);
  });
  it("falls back to English when a locale file is missing, and fills placeholders", async () => {
    await setLanguage("sw");
    expect(t("offset.sharp", { n: 12 }).length).toBeGreaterThan(0);
    await setLanguage("en");
    expect(t("offset.sharp", { n: 12 })).toBe("12 cents sharp");
    expect(Object.keys(en).length).toBeGreaterThan(40);
  });
});
