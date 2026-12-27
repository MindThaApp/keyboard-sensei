/**
 * Checks every file in src/i18n/locales against en.json: same keys, same {placeholders},
 * valid JSON, no empty values. Run: pnpm locales
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../src/i18n/locales");
const read = (f: string) => JSON.parse(readFileSync(resolve(dir, f), "utf8")) as Record<string, string>;
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort().join(",");
const en = read("en.json");
const strict = process.argv.includes("--strict");
let problems = 0;
let missing = 0;
const report = (f: string, msg: string) => { problems++; console.log(`${f}: ${msg}`); };

for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "en.json").sort()) {
  let d: Record<string, string>;
  try { d = read(f); } catch { report(f, "not valid JSON"); continue; }
  for (const k of Object.keys(en)) {
    if (!(k in d)) { if (strict) report(f, `missing ${k}`); else missing++; }
    else if (!d[k]!.trim()) report(f, `empty ${k}`);
    else if (vars(d[k]!) !== vars(en[k]!)) report(f, `placeholders differ in ${k}`);
  }
  for (const k of Object.keys(d)) if (!(k in en)) report(f, `unknown key ${k}`);
}
if (missing) console.log(`${missing} untranslated key(s) fall back to English (use --strict to fail on them)`);
console.log(problems ? `${problems} problem(s)` : "locales ok");
process.exit(problems ? 1 : 0);
