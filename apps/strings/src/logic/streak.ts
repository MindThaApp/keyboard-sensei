/** Practice seconds per local calendar day, keyed "YYYY-MM-DD". */
export type PracticeLog = Record<string, number>;

export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/**
 * Consecutive days (ending today, or yesterday if today has not reached the
 * threshold yet) with at least `minSeconds` of listened practice.
 */
export function currentStreak(log: PracticeLog, today: Date, minSeconds: number): number {
  const counts = (d: Date) => (log[dayKey(d)] ?? 0) >= minSeconds;
  let day = counts(today) ? today : addDays(today, -1);
  let n = 0;
  while (counts(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(log: PracticeLog, minSeconds: number): number {
  const days = Object.keys(log).filter((k) => log[k]! >= minSeconds).sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of days) {
    const [y, m, d] = k.split("-").map(Number) as [number, number, number];
    const date = new Date(y, m - 1, d);
    run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = date;
  }
  return best;
}
