import { afterEach, describe, expect, it } from "vitest";
import { isRtl, resolveLanguage, setLanguage, t, LANGUAGES, type LanguageCode, type MessageKey } from "./index";
import en from "./locales/en.json";

const localeModules = import.meta.glob<{ default: Record<string, string> }>("./locales/*.json", { eager: true });
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort().join(",");
const enKeys = Object.keys(en).sort() as MessageKey[];
const NEWER_KEYS: readonly MessageKey[] = [
  "rec.toggle",
  "rec.privacy",
  "rec.title",
  "rec.empty",
  "rec.delete",
  "rec.deleteAll",
  "rec.confirmAll",
  "settings.reducedMotion",
];

afterEach(async () => {
  await setLanguage("en");
});

describe("i18n", () => {
  it("lists 20 languages with unique codes", () => {
    expect(LANGUAGES).toHaveLength(20);
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(20);
  });

  it("resolves device languages and regional subtags", () => {
    expect(resolveLanguage("auto", ["pt-BR", "en"])).toBe("pt");
    expect(resolveLanguage("auto", ["zh-Hans-CN"])).toBe("zh");
    expect(resolveLanguage("auto", ["xx", "fr-CA", "en"])).toBe("fr");
    expect(resolveLanguage("auto", ["xx"])).toBe("en");
    expect(resolveLanguage("auto", [])).toBe("en");
    expect(resolveLanguage("ko")).toBe("ko");
    expect(resolveLanguage("es-419")).toBe("es");
    expect(resolveLanguage("unknown")).toBe("en");
  });

  it("marks only Arabic and Urdu right-to-left", () => {
    for (const lang of LANGUAGES) {
      expect(isRtl(lang.code)).toBe(lang.code === "ar" || lang.code === "ur");
    }
    expect(isRtl("xx")).toBe(false);
  });

  it("loads locales, updates document lang/dir, and fills single and multiple placeholders", async () => {
    await setLanguage("ar");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(t("settings.reducedMotion")).not.toBe(en["settings.reducedMotion"]);

    await setLanguage("de");
    expect(document.documentElement.lang).toBe("de");
    expect(document.documentElement.dir).toBe("ltr");
    expect(t("rec.delete")).toBe("Löschen");

    await setLanguage("en");
    expect(t("offset.sharp", { n: 12 })).toBe("12 cents sharp");
    expect(t("play.summary", { cents: 5, ms: 18 })).toBe("Average 5 cents off · timing 18 ms");
    expect(t("play.info", { bpm: 80, cents: 30 })).toBe("80 BPM · ±30 cents");
    expect(t("learn.tier")).toBe("Tier ");
    expect(Object.keys(en).length).toBeGreaterThan(40);
  });

  it("ships a complete, placeholder-safe locale file for every supported language", () => {
    for (const lang of LANGUAGES) {
      const mod = localeModules[`./locales/${lang.code}.json`];
      expect(mod, `missing locale file for ${lang.code}`).toBeDefined();
      const dict = mod!.default;
      expect(Object.keys(dict).sort(), `key mismatch in ${lang.code}.json`).toEqual(enKeys);
      for (const key of enKeys) {
        const value = dict[key];
        expect(typeof value, `${lang.code}.${key} must be a string`).toBe("string");
        expect(value!.trim().length, `${lang.code}.${key} must be non-empty`).toBeGreaterThan(0);
        expect(placeholders(value!), `placeholders differ in ${lang.code}.${key}`).toBe(placeholders(en[key]));
      }
    }
  });

  it("translates recording and reduced-motion strings in all 19 non-English locales", async () => {
    for (const lang of LANGUAGES) {
      if (lang.code === "en") continue;
      await setLanguage(lang.code as LanguageCode);
      for (const key of NEWER_KEYS) {
        const translated = t(key);
        expect(translated.trim().length, `${lang.code}.${key} empty`).toBeGreaterThan(0);
        expect(translated, `${lang.code}.${key} fell back to English`).not.toBe(en[key]);
      }
    }
  });
});
