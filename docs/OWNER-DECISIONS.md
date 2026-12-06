# Owner decisions

A living log. One line per item: what it is, the options, the recommendation, and what it blocks.
Easy or reversible calls go ahead on the recommended default and are listed under "Proceeding on default".
Store, pricing, paid API runs, legal wording, deleting data, creating repos or accounts, and brand choices wait for the owner.

## Open (waiting on the owner)

- **Name check on the stores.** Options: search Google Play and Partner Center by hand for "MIDI Portal". Recommendation: do it before any listing is submitted. A web search found no conflict but cannot browse the stores. Blocks: store submission.
- **Non-English store listings.** Options: redo the 24 drafts from `en-US`, or leave them. Recommendation: redo before submission. Blocks: store submission in those languages.
- **Internal identifier rename** (repo name, `applicationId`, `MusicPortal*` Windows names). Options: keep, or rename in a planned step. Recommendation: keep for now. Blocks: nothing today.
- **Shared notation renderer.** Options: extract `NotationRenderer` into a package for the strings app, or let that app copy it. Recommendation: extract. Blocks: the strings app's staff and tab rendering.

## Proceeding on default

- **Course packs.** Guitar and violin are served only when `COURSE_PACKS` enables them; default is piano only.
- **Tuner.** Piano-only (chromatic) in this app.
- **Stored instrument choices.** Guitar or violin values from older installs are read as piano and left in storage.
- **Internal identifiers** stay unchanged (documented in `docs/HANDOVER.md`).

## Decided

- **Product name** is MIDI Portal (2026-12-06); "Music Portal" is retired.
- **Violin and guitar** live outside this app. Violin goes to the separate strings app; guitar's home is Strings Portal, later. Guitar content stays in `mp/integration` for now. MIDI Portal stays piano-only.
- **Score import (ABC and Humdrum kern)** is part of MIDI Portal. A check against the archive branch showed the parsers, fixtures, upload hooks, route tests and ops note are already on this branch with identical content, so there was nothing left to port.
