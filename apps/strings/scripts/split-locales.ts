/**
 * Splits one combined translation file ({ "<code>": { key: text } }) into src/i18n/locales/<code>.json,
 * then run `pnpm locales` to check them. Run: pnpm locales:split path/to/all.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const input = process.argv[2];
if (!input) throw new Error("usage: pnpm locales:split <combined.json>");
const raw = readFileSync(input, "utf8").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
const all = JSON.parse(raw) as Record<string, Record<string, string>>;
const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../src/i18n/locales");
const codes = "zh hi es fr ar bn pt ru ur id de ja sw mr te tr ta vi ko".split(" ");
for (const code of Object.keys(all)) {
  if (!codes.includes(code)) { console.log(`skipped unknown code ${code}`); continue; }
  writeFileSync(resolve(dir, `${code}.json`), JSON.stringify(all[code], null, 2) + "\n");
  console.log(`wrote ${code}.json`);
}
