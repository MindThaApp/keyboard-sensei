# Translation prompt

Use with `missing-keys-en.json` (the English messages that ar, bn-BD, fil-PH, hi-IN, id-ID,
nl-NL, sv-SE, th-TH, tr-TR, ur-PK and vi-VN still lack). One language per run.

```
You are a professional software localiser. Translate the JSON file I attach from English into
<LANGUAGE> (locale <LOCALE_CODE>) for "MIDI Portal", a piano-learning app used by hobbyists.

Output: one valid JSON object with exactly the same keys, in the same order. Only the values
change. No comments, no markdown fences, no extra keys.

Rules:
1. Keep every placeholder exactly as written: {name}, {count}, {n} and so on. Never translate,
   rename or remove them.
2. Keep ICU plural/select syntax intact: {count, plural, one {# note} other {# notes}}.
   Translate only the text inside the braces. Use only the plural categories <LOCALE_CODE>
   really has (for example ar: zero, one, two, few, many, other; ja/th/vi/id: other only),
   always include "other", and keep "#" for the number.
3. Keep tags exactly as written, such as <strong>...</strong> and <link>...</link>. Translate
   the text between them, not the tag names.
4. Keep these unchanged: "MIDI Portal", "MIDI", "Piano check" may be translated naturally but
   stay consistent, "A4", "Hz", note names (C4, A2), "USB", "Bluetooth".
5. Tone: clear, friendly, plain language, second person. Use the informal "you" where the
   language has one, unless that sounds rude in <LANGUAGE>. Keep the length close to the English
   so it fits buttons; shorten rather than pad.
6. Terms: use the standard musical terms of <LANGUAGE> (tuning pegs, tuning lever, inharmonicity,
   partials, cents, sharp/flat). If a term has no common translation, keep the English term in
   parentheses once.
7. Safety text (keys containing "safety") must keep its full meaning: using a proper tuning
   lever, eye protection, small movements, and calling a qualified piano technician. Do not
   soften or drop any warning.
8. Do not add or remove sentences. Do not translate JSON keys.
9. For right-to-left languages (ar, ur-PK) keep placeholders, tags and Latin terms exactly as
   written and in logical order.

After the JSON, on a separate line outside it, list any term you were unsure about.
```

After you have the result, save it as `translated-<LOCALE_CODE>.json`, check it with
`python3 -c "import json;json.load(open('translated-xx.json'))"`, and merge it into
`apps/web/src/i18n/locales/<LOCALE_CODE>.json`. Then lower or remove that locale's entry in
`apps/web/src/i18n/pendingTranslations.ts` and run `pnpm --filter @keyboard-sensei/web exec vitest run src/i18n`.
Have a native speaker review the safety messages before release.
