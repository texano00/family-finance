export type Frequency = "weekly" | "monthly" | "yearly";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function assertISODate(value: string): string {
  if (!ISO_DATE.test(value)) throw new Error("INVALID_DATE");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("INVALID_DATE");
  }
  return value;
}

export function todayISO(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function addDaysISO(isoDate: string, days: number): string {
  const [year, month, day] = assertISODate(isoDate).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Adds months while keeping the anchor day, clipped to the target month length. */
export function addMonthsClipped(isoDate: string, months: number, anchorDay?: number): string {
  const [year, month, day] = assertISODate(isoDate).split("-").map(Number);
  const anchor = anchorDay ?? day;
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth();
  const clippedDay = Math.min(anchor, daysInMonth(targetYear, targetMonth));
  return new Date(Date.UTC(targetYear, targetMonth, clippedDay)).toISOString().slice(0, 10);
}

export function addYearsClipped(isoDate: string, years: number, anchorDay?: number): string {
  const [year, month, day] = assertISODate(isoDate).split("-").map(Number);
  const anchor = anchorDay ?? day;
  const targetYear = year + years;
  const clippedDay = Math.min(anchor, daysInMonth(targetYear, month - 1));
  return new Date(Date.UTC(targetYear, month - 1, clippedDay)).toISOString().slice(0, 10);
}

/**
 * Generates occurrence dates from `start` through `end` inclusive.
 * Monthly and yearly occurrences keep the start day-of-month, clipped per month,
 * so dates never drift.
 */
export function occurrenceDates(
  frequency: Frequency,
  start: string,
  end: string
): string[] {
  assertISODate(start);
  assertISODate(end);
  if (end < start) throw new Error("END_BEFORE_START");
  const anchorDay = Number(start.slice(8, 10));
  const dates: string[] = [];

  if (frequency === "weekly") {
    let cursor = start;
    while (cursor <= end) {
      dates.push(cursor);
      cursor = addDaysISO(cursor, 7);
    }
    return dates;
  }

  let step = 0;
  for (;;) {
    const candidate =
      frequency === "monthly"
        ? addMonthsClipped(start, step, anchorDay)
        : addYearsClipped(start, step, anchorDay);
    if (candidate > end) break;
    dates.push(candidate);
    step += 1;
    if (step > 10_000) throw new Error("TOO_MANY_OCCURRENCES");
  }
  return dates;
}

export function monthRange(year: number, monthIndex: number): { from: string; to: string } {
  const from = new Date(Date.UTC(year, monthIndex, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10);
  return { from, to };
}
