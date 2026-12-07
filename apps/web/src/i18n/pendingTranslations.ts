/**
 * Locales whose catalogues are still missing messages that were added after they were written
 * (the microphone, tuning-aid, Piano check and tuner screens). At run time a missing message
 * shows the English text (see `t` in core.ts), so the app stays usable. The catalogue tests let
 * these locales lack keys but never carry extra ones, and cap how many may be missing so the
 * list can only shrink. Remove a locale from this table once it has been translated in full.
 */
export const PENDING_TRANSLATIONS: Readonly<Record<string, number>> = {
  ar: 292, "bn-BD": 292, "fil-PH": 292, "hi-IN": 292, "id-ID": 292, "nl-NL": 292,
  "sv-SE": 292, "th-TH": 292, "tr-TR": 292, "ur-PK": 292, "vi-VN": 292,
};
