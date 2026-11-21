import type { Frequency } from "@/lib/dates";
import { occurrenceDates } from "@/lib/dates";
import { HttpError } from "@/server/http/errors";

/**
 * Materializes occurrence dates for a recurring definition. Occurrences are stored as expense
 * rows, so edits can regenerate future rows without touching the past.
 */
export function generateOccurrences(
  frequency: Frequency,
  startDate: string,
  endDate: string
): string[] {
  try {
    return occurrenceDates(frequency, startDate, endDate);
  } catch (error) {
    const message = error instanceof Error ? error.message : "INVALID_RECURRENCE";
    if (message === "END_BEFORE_START") throw new HttpError(422, "END_BEFORE_START");
    if (message === "INVALID_DATE") throw new HttpError(422, "INVALID_DATE");
    throw new HttpError(422, "INVALID_RECURRENCE");
  }
}
