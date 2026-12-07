# Shared Practice Diary (`@keyboard-sensei/practice`)

Status: draft specification, 2026-12-07.
Applies to: **MIDI Portal** (`apps/web`, `apps/mobile`, `apps/windows`) and **Strings Portal** (`apps/strings`).
Package path: `packages/practice` (`@keyboard-sensei/practice`).

---

## 1. Purpose and Monorepo Fit

Both **MIDI Portal** (piano) and **Strings Portal** (violin, with viola, cello, and guitar planned) need a durable, offline-first practice diary covering streaks, daily and weekly goals, structured practice session logs, and local audio/MIDI recordings over time.

Today, practice state is split across incompatible implementations:

- **Strings Portal** (`apps/strings`) stores daily seconds in `localStorage` (`src/storage/store.ts`), computes streaks in `src/logic/streak.ts`, and stores audio `Blob`s inline inside a single IndexedDB object store (`src/storage/recordings.ts`).
- **MIDI Portal** (`apps/web`) tracks exercise and play-along attempts through `apps/web/src/services/api.ts` and `apps/web/src/offline/`, records MIDI via `MidiRecorder` in `packages/playalong-core/src/midiRecorder.ts`, and maintains a strict browser storage key inventory in `apps/web/src/state/storageKeys.ts`.

Following `docs/specs/SHARED-PACKAGES.md`, `@keyboard-sensei/practice` extracts the shared diary domain model, pure streak/goal/analytics logic, pluggable local storage adapters, non-destructive export/import serializers, and i18n string keys into a single TypeScript workspace package (`exports` pointing directly at `./src/*.ts`, consumed via `"@keyboard-sensei/practice": "workspace:*"` with a `tsconfig.json` project reference).

### Design Principles

1. **Pure domain core, zero DOM imports in core modules:** Streak calculation, goal evaluation, session aggregation, and export serialization run identically in browsers, WebView2, Capacitor, and Node/Vitest.
2. **Instrument decoupling:** Common session fields (`instrument`, `localDate`, `activeDurationSec`, `tempoBpm`, `piece`, `notes`) are shared; instrument-specific grading telemetry lives inside a discriminated union so MIDI Portal never imports violin bowing/intonation code and Strings Portal never imports piano MIDI/hand-split code.
3. **Offline-first and 100% local by default:** All diary entries, goals, and recordings persist on the learner's device with zero required backend and zero telemetry.
4. **Non-destructive media storage:** Recording metadata is stored separately from binary payloads (`BlobRef`), allowing fast list queries without loading megabytes of audio/MIDI into memory and enabling safe export or selective pruning.

---

## 2. Data Model

All persisted records carry a `schemaVersion: number` (starting at `1`) to support forward-only, idempotent migrations.

### 2.1 Calendar Dates and Timezone Safety

Streaks and daily goals are evaluated on **local civil calendar dates**, never UTC timestamps, so practicing at 23:30 local time or traveling across time zones / Daylight Saving Time (DST) transitions never splits or double-counts a day.

```ts
/** ISO 8601 local civil date formatted strictly as "YYYY-MM-DD". */
export type CalendarDate = `${number}-${string}-${string}`;

/** ISO 8601 UTC timestamp, e.g. "2026-12-07T14:30:00.000Z". */
export type IsoUtcTimestamp = string;

/** IANA time zone identifier, e.g. "Europe/London", "America/New_York", "UTC". */
export type IanaTimeZone = string;
```

- **Local date derivation:** Derived via `Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })` (which outputs `YYYY-MM-DD`), falling back to local `Date` year/month/day getters if the runtime rejects an unknown timezone.
- **DST-safe calendar arithmetic:** `addCalendarDays(date: CalendarDate, deltaDays: number): CalendarDate` parses `(year, month, day)` and uses `Date.UTC(year, month - 1, day + deltaDays)` to step strictly by civil calendar days without 23-hour / 25-hour DST drift.
- **Timezone travel rule (`ASSUMPTION`):** Each session stores the `localDate` and `timezone` captured when the session ended. Historical sessions retain their recorded `localDate` when the learner later changes time zones; streak evaluation compares civil `CalendarDate` strings against the device's current local `today`.
- **Midnight rollover rule (`ASSUMPTION`):** A session that starts before midnight and ends after midnight is attributed to the `localDate` of `endedAt` unless its duration exceeds 4 hours, in which case it is clamped/split only if the host app explicitly splits it. In v1, single-day attribution to `endedAt` keeps session-to-day mapping 1:1.

### 2.2 Streaks and Rest Days

```ts
/** 0 = Sunday .. 6 = Saturday (matches Date.prototype.getDay()). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface RestDayPolicy {
  /** Recurring weekly rest days, e.g. [0] for Sunday. Max 3 days/week in v1. */
  scheduledWeekdays: Weekday[];
  /** Explicit one-off rest dates (illness, travel, manual freeze), YYYY-MM-DD. */
  explicitRestDates: CalendarDate[];
  /**
   * Optional earned freeze allowance per rolling 7-day window (0 = disabled).
   * ASSUMPTION: v1 defaults to 0 automatic freezes; learners explicitly mark a
   * rest day or configure scheduledWeekdays so streak math stays transparent.
   */
  autoFreezesPerWeek: number;
}

export type DayStatus =
  | "met"          // activeDurationSec >= effectiveDailyGoalSec
  | "partial"      // activeDurationSec > 0 but < effectiveDailyGoalSec
  | "rest"         // scheduled or explicit rest day (with 0 or partial practice)
  | "missed";      // 0 practice and not a rest day

export interface StreakSummary {
  /** Consecutive "met" days ending today (or yesterday if today is not yet met). */
  currentDays: number;
  /** Longest historical streak of "met" days. */
  longestDays: number;
  /** Whether today's goal is already met. */
  todayMet: boolean;
  /** Active practice seconds logged today. */
  todayActiveSec: number;
  /** Effective daily goal in seconds for today. */
  todayGoalSec: number;
  /** Rest days bridged inside the current streak (preserved, not counted as practiced). */
  restDaysInCurrentRun: number;
  /** Most recent CalendarDate with DayStatus === "met", or null. */
  lastMetDate: CalendarDate | null;
}
```

**Streak Semantics:**
- A day counts as `"met"` when the sum of `activeDurationSec` across all sessions on that `localDate` (filtered by instrument or combined across instruments, per query option) is `>= effectiveDailyGoalSec`.
- **Rest day behavior:** A `"rest"` day **preserves** an active streak across the gap without incrementing `currentDays` or `longestDays`. If a learner *does* meet their goal on a scheduled rest day, that day upgrades to `"met"` and increments the streak.
- **Grace window:** Until local midnight of `today`, if `today` is not yet `"met"`, `currentDays` is anchored at `yesterday` (walking backward across `"met"` and `"rest"` days), matching `apps/strings/src/logic/streak.ts`.

### 2.3 Daily and Weekly Goals

```ts
export interface PracticeGoal {
  id: string;
  /** "all" applies across every instrument; otherwise scoped to one instrument. */
  scope: "all" | PracticeInstrument;
  /** Minimum active minutes to mark a calendar day as "met" (1–120; default 5). */
  dailyMinutes: number;
  /** Weekly active minutes target (optional; e.g. 60). */
  weeklyMinutes: number | null;
  /** Weekly active days target (1–7, optional; e.g. 5). */
  weeklyDaysTarget: number | null;
  /** ISO weekday start of the learner's week (0 = Sunday, 1 = Monday; default 1). */
  weekStartsOn: Weekday;
  restDays: RestDayPolicy;
  /** First CalendarDate this goal configuration takes effect. */
  effectiveFrom: CalendarDate;
  updatedAt: IsoUtcTimestamp;
}

export interface WeeklyGoalProgress {
  weekStart: CalendarDate;
  weekEnd: CalendarDate;
  activeSec: number;
  targetSec: number | null;
  daysMet: number;
  daysTarget: number | null;
  /** Per-day breakdown in chronological order (7 entries). */
  days: Array<{
    date: CalendarDate;
    activeSec: number;
    goalSec: number;
    status: DayStatus;
  }>;
}
```

- **Effective-date snapshots:** Updating a goal appends a new `PracticeGoal` record with `effectiveFrom = today` (or updates today's entry in place). Historical streak calculations resolve the goal whose `effectiveFrom <= date` is latest, preventing a goal increase from retroactively breaking past streaks.
- **Default alignment:** `dailyMinutes` defaults to `5` (matching `STREAK_MINUTES` in `apps/strings/src/config/app.ts`) and accepts `1–120` (matching `apps/strings` and MIDI Portal's `AuthUser.daily_goal_minutes`).

### 2.4 Practice Session Log

```ts
import type { PlayedInstrument } from "@keyboard-sensei/shared-types";

/**
 * Extends PlayedInstrument ("piano" | "guitar" | "violin") with planned strings
 * without breaking @keyboard-sensei/shared-types compatibility.
 * ASSUMPTION: "viola" and "cello" will be added to PlayedInstrument when those
 * courses ship; PracticeInstrument accepts them ahead of time.
 */
export type PracticeInstrument = PlayedInstrument | "viola" | "cello";

export type PracticeSessionSource =
  | "lesson"
  | "playalong"
  | "gym"
  | "freeplay"
  | "warmup"
  | "tuner";

export interface PracticePieceRef {
  /** Stable identifier from course-content, catalogue, or song library (if any). */
  pieceId?: string;
  exerciseId?: string;
  lessonId?: string;
  /** Human-readable title displayed even if the source pack is later removed. */
  title: string;
  composer?: string;
  /** Optional bar range practiced (1-based inclusive for display consistency). */
  barRange?: { startBar: number; endBar: number };
}

/** Instrument-agnostic summary metrics safe to render in shared history views. */
export interface SessionCommonMetrics {
  /** Overall 0–100 score, or null for unscored modes (e.g. piano wait-mode, freeplay). */
  score: number | null;
  /** Overall 0–100 accuracy (pitch/note accuracy), or null if unscored. */
  accuracyPct: number | null;
  /** Timing/rhythm accuracy 0–100, or null if untimed. */
  rhythmAccuracyPct: number | null;
  /** True when the run was unscored practice (e.g. "Wait for me" or free play). */
  unscored: boolean;
}

/** Piano / MIDI Portal specific telemetry (opaque to Strings Portal). */
export interface PianoMidiMetrics {
  kind: "piano-midi";
  hands: "both" | "right" | "left";
  practiceLevel?: "full" | "simplified" | "easy" | "melody";
  waitMode: boolean;
  noteCount?: number;
  chordAccuracyPct?: number | null;
  dynamicsScore?: number | null;
  velocitySpread?: number | null;
  inputSource: "web-midi" | "native-midi-bridge" | "mic" | "virtual-keyboard";
}

/** Strings Portal (violin/viola/cello) specific telemetry (opaque to MIDI Portal). */
export interface StringsPitchMetrics {
  kind: "strings-pitch";
  /** Reference A4 pitch in Hz (e.g. 440, 442). */
  referenceA4Hz: number;
  /** Intonation tolerance window used when grading, in cents (e.g. 30). */
  intonationToleranceCents: number;
  /** Mean absolute pitch error across pitched notes, in cents. */
  meanAbsCents: number | null;
  /** Percentage of expected notes within intonationToleranceCents (0–100). */
  withinTolerancePct: number | null;
  /** Mean absolute onset timing error in milliseconds. */
  meanAbsTimingMs: number | null;
  /** Optional count of notes flagged sharp / flat / missed. */
  verdictCounts?: {
    good: number;
    sharp: number;
    flat: number;
    wrongNote: number;
    missed: number;
  };
  /** Optional bowing/position context from ViolinHint (display/diary metadata only in v1). */
  stringsUsed?: Array<"G" | "D" | "A" | "E" | "C">;
  positionsUsed?: number[];
}

export interface GenericInstrumentMetrics {
  kind: "generic";
}

export type InstrumentMetrics =
  | PianoMidiMetrics
  | StringsPitchMetrics
  | GenericInstrumentMetrics;

export interface PracticeSession {
  schemaVersion: 1;
  /** Unique client-generated ID (UUID v4 or sortable ULID). */
  id: string;
  instrument: PracticeInstrument;
  source: PracticeSessionSource;
  startedAt: IsoUtcTimestamp;
  endedAt: IsoUtcTimestamp;
  /** Civil calendar date attributed to this session, YYYY-MM-DD. */
  localDate: CalendarDate;
  timezone: IanaTimeZone;
  /**
   * Seconds of active playing/listening (excludes paused/idle time).
   * Feeds streaks and daily/weekly goals.
   */
  activeDurationSec: number;
  /** Total elapsed wall-clock seconds from start to stop. */
  wallDurationSec: number;
  piece: PracticePieceRef | null;
  /** Authored or metronome tempo in BPM, if applicable. */
  tempoBpm: number | null;
  /** Continuous tempo scaling percentage (10–250, matching ExerciseTempoPct). */
  tempoPct: number | null;
  summary: SessionCommonMetrics;
  metrics: InstrumentMetrics;
  /** Learner-authored diary notes (plain text, max 4,000 chars). */
  notes: string;
  /** Free-form lowercase tags, e.g. ["shifting", "slow-practice"]. */
  tags: string[];
  /** Linked local recording IDs (RecordingEntry.id). */
  recordingIds: string[];
  /** Soft-delete timestamp for non-destructive undo/trash; null when active. */
  deletedAt: IsoUtcTimestamp | null;
}
```

### 2.5 Recordings Over Time (Metadata vs Binary Payload)

Recording metadata is stored in the diary index; raw audio/MIDI bytes live behind a pluggable `RecordingBlobStore` referenced by `BlobRef`. This guarantees that listing 500 recordings over a year takes milliseconds and uses kilobytes of RAM.

```ts
export type RecordingKind = "audio" | "midi";

export type BlobStorageBackend = "idb" | "opfs" | "fs" | "memory";

export interface BlobRef {
  backend: BlobStorageBackend;
  /**
   * Backend-specific key:
   * - idb: object store key (UUID)
   * - opfs: relative path under OPFS directory "practice-recordings/<id>.<ext>"
   * - fs: app-scoped relative path (never an absolute OS path in exports)
   * - memory: in-memory map key
   */
  key: string;
  mimeType: string;
  byteLength: number;
  /** Optional SHA-256 hex digest computed on write for export/import verification. */
  sha256?: string;
}

export interface RecordingEntry {
  schemaVersion: 1;
  id: string;
  /** Linked PracticeSession.id, or null for standalone recordings. */
  sessionId: string | null;
  instrument: PracticeInstrument;
  kind: RecordingKind;
  title: string;
  piece: PracticePieceRef | null;
  createdAt: IsoUtcTimestamp;
  localDate: CalendarDate;
  durationSec: number;
  /** Optional score snapshot at recording time (0–100). */
  score: number | null;
  /** Optional MIDI-specific metadata (omitted for audio recordings). */
  midiMeta?: {
    noteCount: number;
    bpm: number;
  };
  /** Optional audio-specific metadata (omitted for MIDI recordings). */
  audioMeta?: {
    sampleRateHz?: number;
    channels?: number;
  };
  blobRef: BlobRef;
  /** Optional learner annotation specific to this take. */
  note: string;
  /** Soft-delete timestamp; binary blob is only purged on explicit permanent delete. */
  deletedAt: IsoUtcTimestamp | null;
}
```

---

## 3. Shared Package API Surface (`@keyboard-sensei/practice`)

### 3.1 Package Structure and Subpath Exports

```text
packages/practice/
  package.json
  tsconfig.json
  src/
    index.ts              # Domain types, pure streak/goal/stats functions, PracticeDiaryService
    calendar.ts           # CalendarDate helpers, timezone-safe day stepping
    streak.ts             # Pure streak, rest-day, and weekly goal calculators
    stats.ts              # Aggregations (by piece, by instrument, tempo/accuracy trendlines)
    validation.ts         # Runtime guards and normalization for imported/stored records
    service.ts            # PracticeDiaryService orchestrating storage + blob store
    storage/
      index.ts            # Storage interfaces + adapter exports
      types.ts            # PracticeStorageAdapter, RecordingBlobStore, StorageQuotaInfo
      memory.ts           # In-memory adapters (unit tests & ephemeral fallback)
      indexeddb.ts        # IndexedDB adapter (metadata + optional blob store)
      opfs.ts             # OPFS RecordingBlobStore (browser/WebView2) with capability check
      filesystem.ts       # FilesystemBlobStore contract for native/Electron/Capacitor bridges
    export/
      index.ts            # JSON bundle + RFC 4180 CSV export & idempotent JSON import
    i18n.ts               # PRACTICE_STRINGS_EN, setTranslator, t
```

`package.json` exports (matching workspace convention of TypeScript source exports):

```json
{
  "name": "@keyboard-sensei/practice",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./storage": "./src/storage/index.ts",
    "./export": "./src/export/index.ts",
    "./i18n": "./src/i18n.ts"
  },
  "dependencies": {
    "@keyboard-sensei/shared-types": "workspace:*"
  }
}
```

### 3.2 Pure Domain API (`@keyboard-sensei/practice`)

All functions below are synchronous, side-effect free, and take explicit `today` / `timeZone` arguments so tests are 100% deterministic:

```ts
// Calendar helpers
export function toCalendarDate(date: Date, timeZone?: IanaTimeZone): CalendarDate;
export function addCalendarDays(date: CalendarDate, deltaDays: number): CalendarDate;
export function weekdayOf(date: CalendarDate): Weekday;
export function isValidCalendarDate(value: string): value is CalendarDate;

// Streak & goal computation
export function resolveGoalForDate(
  goals: readonly PracticeGoal[],
  date: CalendarDate,
  scope: "all" | PracticeInstrument,
): PracticeGoal;

export function computeStreak(options: {
  sessions: readonly PracticeSession[];
  goals: readonly PracticeGoal[];
  today: CalendarDate;
  scope?: "all" | PracticeInstrument;
}): StreakSummary;

export function computeWeeklyProgress(options: {
  sessions: readonly PracticeSession[];
  goals: readonly PracticeGoal[];
  weekContaining: CalendarDate;
  scope?: "all" | PracticeInstrument;
}): WeeklyGoalProgress;

// Trends & aggregations (for progress views and piece-over-time charts)
export function aggregateDailyTotals(
  sessions: readonly PracticeSession[],
  filter?: { instrument?: PracticeInstrument; from?: CalendarDate; to?: CalendarDate },
): Record<CalendarDate, number>;

export function pieceProgressSeries(
  sessions: readonly PracticeSession[],
  pieceId: string,
): Array<{
  sessionId: string;
  localDate: CalendarDate;
  tempoBpm: number | null;
  tempoPct: number | null;
  score: number | null;
  accuracyPct: number | null;
  meanAbsCents?: number | null;
}>;
```

### 3.3 Storage Adapter Interfaces (`@keyboard-sensei/practice/storage`)

Separating metadata storage (`PracticeStorageAdapter`) from binary media storage (`RecordingBlobStore`) allows each shell to pick the best backend:

| Runtime / Shell | Metadata Adapter | Recording Blob Store |
|---|---|---|
| Web PWA (modern Chromium/Firefox/Safari) | `IndexedDbPracticeStorage` | `OpfsBlobStore` (fallback: `IndexedDbBlobStore`) |
| Windows Desktop (`apps/windows`, WebView2) | `IndexedDbPracticeStorage` | `OpfsBlobStore` or `FilesystemBlobStore` via host bridge |
| Mobile (`apps/mobile`, `apps/strings` Capacitor 8) | `IndexedDbPracticeStorage` | `FilesystemBlobStore` (Capacitor Filesystem) or `IndexedDbBlobStore` |
| Electron / Node desktop shell (`ASSUMPTION`: future shell) | `IndexedDbPracticeStorage` or JSON/SQLite adapter | `FilesystemBlobStore` (app data directory) |
| Private browsing / storage disabled / Vitest | `MemoryPracticeStorage` | `MemoryBlobStore` |

```ts
export interface SessionQuery {
  instrument?: PracticeInstrument;
  from?: CalendarDate;
  to?: CalendarDate;
  pieceId?: string;
  includeDeleted?: boolean;
  limit?: number;
  offset?: number;
}

export interface PracticeStorageAdapter {
  readonly backend: BlobStorageBackend;
  init(): Promise<void>;

  // Sessions
  putSession(session: PracticeSession): Promise<void>;
  getSession(id: string): Promise<PracticeSession | null>;
  listSessions(query?: SessionQuery): Promise<PracticeSession[]>;
  softDeleteSession(id: string, deletedAt: IsoUtcTimestamp): Promise<void>;
  purgeSession(id: string): Promise<void>;

  // Goals
  putGoal(goal: PracticeGoal): Promise<void>;
  listGoals(scope?: "all" | PracticeInstrument): Promise<PracticeGoal[]>;

  // Recording metadata
  putRecordingMeta(entry: RecordingEntry): Promise<void>;
  getRecordingMeta(id: string): Promise<RecordingEntry | null>;
  listRecordingMeta(query?: {
    instrument?: PracticeInstrument;
    sessionId?: string;
    includeDeleted?: boolean;
  }): Promise<RecordingEntry[]>;
  softDeleteRecordingMeta(id: string, deletedAt: IsoUtcTimestamp): Promise<void>;
  purgeRecordingMeta(id: string): Promise<void>;

  // Schema & lifecycle
  getSchemaVersion(): Promise<number>;
  clearAll(): Promise<void>;
}

export interface RecordingBlobStore {
  readonly backend: BlobStorageBackend;
  isSupported(): Promise<boolean>;
  write(id: string, data: Blob | Uint8Array, mimeType: string): Promise<BlobRef>;
  read(ref: BlobRef): Promise<Blob | null>;
  remove(ref: BlobRef): Promise<void>;
  totalBytes(): Promise<number>;
  clearAll(): Promise<void>;
}
```

### 3.4 Service Facade (`PracticeDiaryService`)

`PracticeDiaryService` wraps a `PracticeStorageAdapter` and `RecordingBlobStore` to enforce invariants:

- `logSession(input)` validates fields, derives `localDate` if omitted, clamps `activeDurationSec >= 0`, and persists atomically.
- `saveRecording(input, bytesOrBlob)` writes the blob first via `RecordingBlobStore.write`, then writes `RecordingEntry` metadata and appends `recordingId` to the linked `PracticeSession` (if `sessionId` is provided). On metadata write failure, it cleans up the orphaned blob.
- `deleteRecording(id, { permanent })` defaults to non-destructive soft delete (`deletedAt = now`), allowing undo; `permanent: true` removes both the blob and metadata row.
- `createDefaultStorage(namespace)` selects `IndexedDbPracticeStorage` (with `namespace` such as `"mp-practice"` or `"strings-practice"`) plus `OpfsBlobStore` when `navigator.storage?.getDirectory` is available, falling back cleanly to `IndexedDbBlobStore`, and finally `MemoryPracticeStorage` if storage throws (e.g. restricted private mode).

---

## 4. Cross-App Integration

### 4.1 Keeping Piano and Violin Decoupled

- `@keyboard-sensei/practice` depends **only** on `@keyboard-sensei/shared-types` (type-only imports). It MUST NOT import `@keyboard-sensei/midi-engine`, `@keyboard-sensei/playalong-core`, `@keyboard-sensei/audio-analysis`, or React.
- Each app provides a tiny mapper module (30–60 lines) translating its native grading/recording results into `PracticeSession` and `RecordingEntry`:

| App | Native Input | Mapped `metrics` | Mapped Recording |
|---|---|---|---|
| **MIDI Portal** (`apps/web`) | `ScoringResult`, `DynamicsResult`, `PracticeHands`, `PracticeLevel`, `MidiRecordingResult` (`@keyboard-sensei/playalong-core`) | `PianoMidiMetrics` (`kind: "piano-midi"`) | `kind: "midi"`, `mimeType: "audio/midi"`, `Uint8Array` bytes from `MidiRecorder.stop()` |
| **Strings Portal** (`apps/strings`) | `AttemptResult` (`apps/strings/src/logic/grade.ts`), `ViolinHint` context, `MediaRecorder` audio `Blob` | `StringsPitchMetrics` (`kind: "strings-pitch"`) | `kind: "audio"`, `mimeType: "audio/webm;codecs=opus"` (or `"audio/mp4"` on Safari/iOS) |

### 4.2 MIDI Portal Integration (`apps/web`, `apps/mobile`, `apps/windows`)

1. **Storage namespace & inventory:** Use IndexedDB database name `mp-practice` and OPFS subdirectory `mp-practice-recordings`. Register `mp-practice` in `apps/web/src/state/storageKeys.ts` (`STORAGE_KEY_INVENTORY`) so `storageKeys.test.ts` stays green.
2. **Coexistence with `mp-offline`:** `mp-offline` remains the offline lesson cache and API outbox; `mp-practice` is the local-first diary store. When an optional signed-in learner syncs attempts to the API, `PracticeSession.id` can serve as `ExerciseAttemptPayload.clientAttemptId` for idempotency.
3. **Wait-for-me runs:** Map `waitMode: true` runs with `summary.unscored = true`, `summary.score = null`, and full `activeDurationSec` so they count toward daily streaks without polluting accuracy averages (matching `playAlongStats` in `apps/web/src/components/progress/PracticeHistory.tsx`).
4. **RecordingPage:** Save local MIDI takes immediately via `PracticeDiaryService.saveRecording` (offline-first) instead of requiring an API upload via `uploadSong`.

### 4.3 Strings Portal Integration (`apps/strings`)

1. **Storage namespace:** Use IndexedDB database name `${STORAGE_PREFIX}-practice` and OPFS subdirectory `${STORAGE_PREFIX}-recordings`.
2. **One-time idempotent migration:** On first startup after upgrading to `@keyboard-sensei/practice`, migrate:
   - `localStorage["${STORAGE_PREFIX}:progress"].practice` (`Record<YYYY-MM-DD, number>`) into synthetic `PracticeSession` entries (`source: "lesson"`, `instrument: "violin"`, `summary.unscored: true`, `notes: ""`, deterministic ID `migrated-day-${date}` so re-running is a no-op).
   - `localStorage["${STORAGE_PREFIX}:settings"].streakMinutes` into the initial `PracticeGoal` (`dailyMinutes`, `effectiveFrom: earliestDateOrToday`).
   - Existing rows in IndexedDB `${STORAGE_PREFIX}-recordings` (`RecordingRow`) into `RecordingEntry` + blob store entries, keeping the legacy database intact until migration is confirmed (`ASSUMPTION`: legacy store is retained read-only for one minor release for safety before optional cleanup).
3. **Retiring duplicate logic:** Replace `apps/strings/src/logic/streak.ts` and `apps/strings/src/storage/recordings.ts` with re-exports or thin wrappers around `@keyboard-sensei/practice`.

---

## 5. Offline-First, Storage Quotas, and Privacy

### 5.1 Zero-Telemetry Privacy Guarantee

- **100% local:** Practice sessions, notes, goals, rest days, and audio/MIDI recordings are stored exclusively on the user's device.
- **No silent uploads:** Neither `@keyboard-sensei/practice` nor its storage adapters make network requests or emit analytics/telemetry events.
- **Opt-in recording:** Recording practice takes remains off by default (`recordPractice: false`), matching Strings Portal's privacy policy.

### 5.2 Quota Management and Resilience

- Query available storage via `navigator.storage?.estimate()` and request persistent storage via `navigator.storage?.persist()` when the user opts into saving recordings (preventing silent browser eviction under storage pressure).
- Catch `QuotaExceededError` on every write and surface a typed `PracticeStorageError("QUOTA_EXCEEDED")` so the UI can prompt the user to export or prune older recordings without losing session metadata.
- **Per-recording soft caps (`ASSUMPTION`):** Recommend a configurable soft warning at 250 MB total local recordings; never auto-delete user recordings without explicit confirmation.

### 5.3 Non-Destructive Export and Import (`@keyboard-sensei/practice/export`)

1. **JSON Backup Bundle (`exportDiaryJson`):**
   - Outputs a versioned envelope `{ format: "keyboard-sensei-practice-diary", schemaVersion: 1, exportedAt, goals, sessions, recordings }` (metadata only by default, or with an optional manifest of recording filenames when paired with a multi-file/ZIP export in the host app).
   - `importDiaryJson(bundle, strategy)` validates schema and merges idempotently by `id` (`"skip-existing" | "prefer-newer" | "replace"`), never silently wiping existing sessions.
2. **CSV Session Log (`exportSessionsCsv`):**
   - Strictly RFC 4180 compliant (UTF-8 with optional BOM for Excel, CRLF line endings, quoted fields with doubled internal quotes).
   - Columns: `id,localDate,startedAt,endedAt,timezone,instrument,source,pieceTitle,composer,activeDurationSec,tempoBpm,tempoPct,score,accuracyPct,rhythmAccuracyPct,meanAbsCents,tags,notes`.
   - **CSV formula-injection protection:** Any text cell (`pieceTitle`, `composer`, `tags`, `notes`) beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with a single apostrophe (`'`) before quoting so opening the file in spreadsheet software cannot execute formulas.

---

## 6. Accessibility and Internationalization

### 6.1 Accessibility Requirements (Host UI & Shared Strings)

- **Non-color state carriers:** Calendar day states (`met`, `partial`, `rest`, `missed`) MUST expose distinct icons/patterns and accessible text labels (e.g. `aria-label="Monday 7 December: Goal met, 12 of 10 minutes"`), never relying on color alone (WCAG 2.1 AA).
- **Live regions:** Streak updates, recording start/stop, and export completion announce via polite `aria-live="polite"` status text (never announcing per-frame audio levels).
- **Keyboard and touch targets:** All diary controls (rest-day toggles, recording playback/delete, export buttons) are keyboard operable with visible focus rings and at least 44×44 CSS px touch targets.
- **Reduced motion & RTL:** Animations respect `prefers-reduced-motion`; calendar grids and timeline rows use CSS logical properties (`margin-inline`, `padding-inline`) for RTL locales (`ar`, `ur`).

### 6.2 Internationalization (`@keyboard-sensei/practice/i18n`)

Follows the exact pattern of `@keyboard-sensei/instrument-ui/src/i18n.ts`:

```ts
export type Translator = (key: string, params?: Record<string, string | number>) => string;
export function setTranslator(fn: Translator | null): void;
export function t(key: string, params?: Record<string, string | number>): string;
export const PRACTICE_STRINGS_EN: Record<string, string>;
```

**Core i18n Key Namespace (`practice.*`):**
- `practice.streak.current`: `"{days} day streak"`
- `practice.streak.longest`: `"Longest streak: {days} days"`
- `practice.streak.todayMet`: `"Daily goal met ({minutes} min)"`
- `practice.streak.todayRemaining`: `"{remaining} min left for today's goal"`
- `practice.streak.restDay`: `"Rest day (streak preserved)"`
- `practice.goal.dailyLabel`: `"Daily goal ({minutes} min)"`
- `practice.goal.weeklyLabel`: `"Weekly goal ({done} of {target} days)"`
- `practice.session.activeDuration`: `"{minutes} min practiced"`
- `practice.session.unscored`: `"Unscored practice"`
- `practice.recording.storedLocally`: `"Stored on this device only"`
- `practice.recording.quotaWarning`: `"Local recording storage is nearly full ({used}). Export or remove older takes."`
- `practice.export.jsonLabel`: `"Export diary backup (JSON)"`
- `practice.export.csvLabel`: `"Export practice log (CSV)"`

All 20 monorepo locales (`en zh hi es fr ar bn pt ru ur id de ja sw mr te tr ta vi ko`) inherit English fallbacks until translated, and locale validation scripts check placeholder parity (`{days}`, `{minutes}`, `{used}`, etc.). Dates, weekdays, and numbers are formatted with `Intl.DateTimeFormat` and `Intl.NumberFormat` using the host's active locale.

---

## 7. Official Standards and Documentation References

- **IndexedDB API (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- **Indexed Database API 3.0 (W3C):** https://www.w3.org/TR/IndexedDB-3/
- **Origin Private File System / OPFS (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system
- **Storage API — `estimate()` and `persist()` (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/Storage_API
- **Web Audio API (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
- **MediaStream Recording API / `MediaRecorder` (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/MediaStream_Recording_API
- **Web MIDI API (MDN):** https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API
- **Web MIDI API Specification (W3C):** https://webaudio.github.io/web-midi-api/
- **`Intl.DateTimeFormat` (MDN):** https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat
- **RFC 4180 — Common Format and MIME Type for CSV Files:** https://www.rfc-editor.org/rfc/rfc4180
- **WCAG 2.1 Guidelines (W3C):** https://www.w3.org/TR/WCAG21/

---

## 8. v1 Scope and Test Plan

### 8.1 v1 Scope

**In scope for v1:**
- `packages/practice` package scaffold (`index`, `storage`, `export`, `i18n` subpath exports).
- Data types for `PracticeSession`, `PracticeGoal`, `RestDayPolicy`, `RecordingEntry`, `BlobRef`, and discriminated `InstrumentMetrics`.
- Pure timezone/DST-safe calendar helpers, streak + rest-day calculator, weekly goal progress, and piece trendline aggregator.
- `MemoryPracticeStorage` + `MemoryBlobStore`, `IndexedDbPracticeStorage` + `IndexedDbBlobStore`, `OpfsBlobStore` (with automatic capability detection and fallback), and `FilesystemBlobStore` interface.
- `PracticeDiaryService` with soft-delete/undo and quota error handling.
- JSON backup export/import and RFC 4180 CSV export with formula-injection escaping.
- Thin integration adapters and one-time migration helpers for MIDI Portal and Strings Portal.

**Out of scope for v1 (deferred to v2+):**
- Cloud backup / multi-device diary sync and conflict resolution (CRDT/server merge).
- ZIP packaging of audio/MIDI binary blobs inside a single archive file (v1 exports JSON/CSV metadata and individual recording downloads).
- Automatic audio transcoding or waveform peak caching.
- Teacher sharing or social leaderboards.

### 8.2 Test Plan (Vitest)

All tests run under the monorepo's `vitest` (`^3.2.4`) setup (`pnpm --filter @keyboard-sensei/practice test`):

1. **Calendar & Timezone (`calendar.test.ts`):**
   - Stepping across leap years (`2028-02-28` -> `2028-02-29` -> `2028-03-01`), year boundaries, and spring-forward / fall-back DST dates across `America/New_York`, `Europe/London`, `Asia/Tokyo`, and `Pacific/Auckland`.
   - `toCalendarDate` near local midnight (23:59 vs 00:01) in non-UTC time zones.
2. **Streaks, Rest Days & Goals (`streak.test.ts`):**
   - Active streak ending today vs yesterday grace window; broken streak on missed day.
   - Scheduled weekly rest days and explicit rest dates preserve streak without inflating `currentDays` or `longestDays`; practicing on a rest day upgrades it to `"met"`.
   - Historical goal changes (`effectiveFrom`) do not retroactively alter past streaks.
   - Weekly progress calculation for both Monday-start (`weekStartsOn: 1`) and Sunday-start (`weekStartsOn: 0`) weeks.
   - Per-instrument vs combined `"all"` scope filtering.
3. **Storage Adapters & Service (`service.test.ts`, `indexeddb.test.ts`, `opfs.test.ts`):**
   - Shared contract test suite executed against `MemoryPracticeStorage`, `IndexedDbPracticeStorage` (with `fake-indexeddb`), and mocked `OpfsBlobStore`.
   - Orphan blob cleanup when metadata write fails; soft-delete exclusion from default queries and permanent purge removing both metadata and blob.
   - `QuotaExceededError` mapping to `PracticeStorageError("QUOTA_EXCEEDED")`.
4. **Export & Import (`export.test.ts`):**
   - Round-trip JSON export -> import into empty store produces identical sessions, goals, and streak totals.
   - Idempotent re-import (`"skip-existing"` and `"prefer-newer"`) creates zero duplicates.
   - CSV quoting (commas, newlines, quotes) and formula-injection escaping (`=SUM(A1)`, `+cmd`, `-1+1`, `@foo`).
5. **Cross-App Migration & Decoupling (`migration.test.ts`):**
   - Migrating Strings Portal's `localStorage` `PracticeLog` and `RecordingRow` fixtures is idempotent and preserves streak totals.
   - Static check / `tsconfig` verification confirming `packages/practice` has zero imports from `@keyboard-sensei/midi-engine`, `@keyboard-sensei/playalong-core`, `@keyboard-sensei/audio-analysis`, or DOM globals in core domain modules.
