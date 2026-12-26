/**
 * Locales allowed to lack messages, with the most that may be missing. Empty: every catalogue is
 * complete. If new English messages ship before their translations, list the locale here; the
 * missing ones show in English at run time (see `t` in core.ts).
 */
export const PENDING_TRANSLATIONS: Readonly<Record<string, number>> = {};
