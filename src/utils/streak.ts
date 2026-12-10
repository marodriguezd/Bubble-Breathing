// Civil-day streak computation (Block 2, audit finding 23).
//
// Streaks are counted in *calendar days*, not in 24-hour spans: each date is
// reduced to a day number built from its local year/month/day components via
// Date.UTC, so a DST day of 23 or 25 hours still counts as exactly one day
// and two consecutive calendar days always differ by exactly 1. This is the
// same algorithm the hub uses in `computeStoreStreak` (zenStore), so the
// streak shown here can never disagree with the one the hub uses to
// evaluate badges. The previous implementation subtracted local midnights
// in milliseconds and floored by 86400000, which breaks on DST transitions.

export function civilDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function computeStreaks(
  dates: Array<Date | string | number>,
  now: Date = new Date()
): { currentStreak: number; longestStreak: number } {
  const dayNumbers = [...new Set(
    dates
      .map(d => civilDayNumber(d instanceof Date ? d : new Date(d)))
      .filter(n => Number.isFinite(n))
  )].sort((a, b) => b - a); // Descending

  let longestStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const n of dayNumbers) {
    run = prev !== null && prev - n === 1 ? run + 1 : 1;
    if (run > longestStreak) longestStreak = run;
    prev = n;
  }

  // Current streak only counts when the most recent session day is
  // today or yesterday (same rule as the hub).
  let currentStreak = 0;
  if (dayNumbers.length > 0 && civilDayNumber(now) - dayNumbers[0] <= 1) {
    currentStreak = 1;
    for (let i = 0; i < dayNumbers.length - 1; i++) {
      if (dayNumbers[i] - dayNumbers[i + 1] === 1) {
        currentStreak++;
      } else {
        break;
      }
    }
  }

  return { currentStreak, longestStreak };
}
