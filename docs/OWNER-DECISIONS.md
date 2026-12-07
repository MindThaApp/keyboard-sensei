# Owner decisions

A living log. One line per item: what it is, the options, the recommendation, and what it blocks.
Easy or reversible calls go ahead on the recommended default and are listed under "Proceeding on default".
Store, pricing, paid API runs, legal wording, deleting data, creating repos or accounts, and brand choices wait for the owner.

## Open (waiting on the owner)

- **Name check on the stores.** Options: search Google Play and Partner Center by hand for "MIDI Portal". Recommendation: do it before any listing is submitted. A web search found no conflict but cannot browse the stores. Blocks: store submission.
- **Non-English store listings.** Options: redo the 24 drafts from `en-US`, or leave them. Recommendation: redo before submission. Blocks: store submission in those languages.
- **Internal identifier rename** (repo name, `applicationId`, `MusicPortal*` Windows names). Options: keep, or rename in a planned step. Recommendation: keep for now. Blocks: nothing today.

## Proceeding on default

- **Translations for 11 locales** (ar, bn-BD, fil-PH, hi-IN, id-ID, nl-NL, sv-SE, th-TH, tr-TR, ur-PK, vi-VN) lack 292 messages (microphone, tuning aid, Piano check, tuner). They show English until translated; `apps/web/src/i18n/pendingTranslations.ts` caps the gap so it can only shrink. Options: commission or machine-translate with review. Recommendation: translate with a native review, since the Piano check safety text is safety wording.

- **Course packs.** Guitar and violin are served only when `COURSE_PACKS` enables them; default is piano only.
- **Tuner.** Piano-only (chromatic) in this app.
- **Stored instrument choices.** Guitar or violin values from older installs are read as piano and left in storage.
- **Notation renderer** was extracted into `packages/instrument-ui` so the strings app can use it.
- **Internal identifiers** stay unchanged (documented in `docs/HANDOVER.md`).

## Decided

- **Product name** is MIDI Portal (2026-12-06); "Music Portal" is retired.
- **Violin and guitar** live outside this app. Violin goes to the separate strings app; guitar's home is Strings Portal (confirmed by the owner). Guitar content stays in `mp/integration` for now. MIDI Portal stays piano-only.
- **Score import (ABC and Humdrum kern)** is part of MIDI Portal. A check against the archive branch showed the parsers, fixtures, upload hooks, route tests and ops note are already on this branch with identical content, so there was nothing left to port.
