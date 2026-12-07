# Store listing texts

Listing copy for Google Play and the Microsoft Store, kept in the repo so every
release uses the same words. The full, per-language drafts are in
`docs/store/listings/` (`en-US` is the source; the other languages need redoing from
it, see `docs/store/listings/README.md`). No prices, account ids or product ids belong
in these files.

Rules:

- The first two releases under the name MIDI Portal say **"formerly Midivory"** in the
  short description, the full description and the release notes, so existing users
  recognise the update.
- Describe only what the release actually contains.
- Renaming a listing keeps the package (`com.midivory.app` on Play), ratings and
  reviews. The package and bundle identifiers stay as they are for now (see the
  note in the README).
- MIDI Portal is the piano app. Guitar and violin are not mentioned here; the strings
  app has its own listings.

## Google Play

| Field | Text | Limit |
|---|---|---|
| App name | `MIDI Portal: Piano Lessons` | 26 / 30 |
| Installed app label | `MIDI Portal` (`strings.xml` `app_name`) | - |
| Short description | `Piano lessons and play-along songs that listen, plus a piano check.` | 66 / 80 |

### Release notes (first release under the new name)

```
MIDI Portal (formerly Midivory). Same app, same account, same progress, with a new
name and icon, and a sharper focus on learning piano.
```

## Microsoft Store

| Field | Text |
|---|---|
| Product name | `MIDI Portal` |
| Short description | `Learn piano with lessons and play-along songs that listen to you, plus a check for your acoustic piano.` |
| Description | `docs/store/listings/en-US/microsoft-store.md` |
| Privacy policy URL | `https://<web domain>/privacy` (the web domain stays as it is for now) |

## Web

| Place | Text |
|---|---|
| Page title (`apps/web/index.html`) | `MIDI Portal: Piano Lessons and Play-Along` |
| PWA name / short name (`manifest.webmanifest`) | `MIDI Portal` |
