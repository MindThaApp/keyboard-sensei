import en from "./locales/en.json";

/** The 20 most spoken languages. English is the source of truth and the fallback for any missing key. */
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "zh", name: "中文" },
  { code: "hi", name: "हिन्दी" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "ar", name: "العربية", rtl: true },
  { code: "bn", name: "বাংলা" },
  { code: "pt", name: "Português" },
  { code: "ru", name: "Русский" },
  { code: "ur", name: "اردو", rtl: true },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "de", name: "Deutsch" },
  { code: "ja", name: "日本語" },
  { code: "sw", name: "Kiswahili" },
  { code: "mr", name: "मराठी" },
  { code: "te", name: "తెలుగు" },
  { code: "tr", name: "Türkçe" },
  { code: "ta", name: "தமிழ்" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "ko", name: "한국어" },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export type MessageKey = keyof typeof en;
type Messages = Partial<Record<MessageKey, string>>;

const loaders = import.meta.glob<{ default: Messages }>("./locales/*.json");
let active: Messages = {};

/** Resolves "auto" (or any browser tag such as "pt-BR") to a supported code. */
export function resolveLanguage(pref: string, navigatorLanguages: readonly string[] = []): LanguageCode {
  const candidates = pref === "auto" ? navigatorLanguages : [pref];
  for (const tag of candidates) {
    const base = tag.toLowerCase().split("-")[0];
    const hit = LANGUAGES.find((l) => l.code === base);
    if (hit) return hit.code;
  }
  return "en";
}

export const isRtl = (code: string): boolean => LANGUAGES.some((l) => l.code === code && "rtl" in l && l.rtl);

/** Loads a locale file (missing files fall back to English) and sets the document language and direction. */
export async function setLanguage(code: LanguageCode): Promise<void> {
  const load = loaders[`./locales/${code}.json`];
  active = code === "en" || !load ? {} : (await load()).default;
  if (typeof document !== "undefined") {
    document.documentElement.lang = code;
    document.documentElement.dir = isRtl(code) ? "rtl" : "ltr";
  }
}

export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  const text = active[key] ?? en[key];
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}
