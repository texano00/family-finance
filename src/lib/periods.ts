import { addMonthsClipped, todayISO } from "./dates";

export const RELATIVE_PERIODS = [
  "all",
  "this_month",
  "last_month",
  "last_3_months",
  "this_year",
  "last_year",
] as const;

export type RelativePeriod = (typeof RELATIVE_PERIODS)[number];

export interface DateRange {
  from?: string;
  to?: string;
}

export function isRelativePeriod(value: string | undefined): value is RelativePeriod {
  return (
    typeof value === "string" &&
    (RELATIVE_PERIODS as readonly string[]).includes(value)
  );
}

function monthStart(year: number, monthIndex: number): string {
  return new Date(Date.UTC(year, monthIndex, 1)).toISOString().slice(0, 10);
}

function monthEnd(year: number, monthIndex: number): string {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10);
}

/**
 * Resolves a relative period into an inclusive ISO date range. Relative periods
 * take precedence over absolute from/to inputs; "all" (or an empty value) falls
 * back to the absolute inputs.
 */
export function resolveDateRange(
  period: string | undefined,
  from: string | undefined,
  to: string | undefined,
  today: string = todayISO()
): DateRange {
  if (isRelativePeriod(period) && period !== "all") {
    const year = Number(today.slice(0, 4));
    const monthIndex = Number(today.slice(5, 7)) - 1;
    switch (period) {
      case "this_month":
        return { from: monthStart(year, monthIndex), to: today };
      case "last_month":
        return {
          from: monthStart(year, monthIndex - 1),
          to: monthEnd(year, monthIndex - 1),
        };
      case "last_3_months":
        return { from: addMonthsClipped(today, -3), to: today };
      case "this_year":
        return { from: `${year}-01-01`, to: today };
      case "last_year":
        return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    }
  }
  return { from: from || undefined, to: to || undefined };
}
