import { describe, expect, it } from "vitest";
import { addMonthsClipped, occurrenceDates } from "@/lib/dates";

describe("recurrence dates", () => {
  it("generates weekly occurrences inclusively", () => {
    expect(occurrenceDates("weekly", "2026-01-01", "2026-01-22")).toEqual([
      "2026-01-01",
      "2026-01-08",
      "2026-01-15",
      "2026-01-22",
    ]);
  });

  it("generates monthly occurrences without drift on short months", () => {
    expect(occurrenceDates("monthly", "2026-01-31", "2026-05-31")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });

  it("includes the end date when it is an occurrence", () => {
    const dates = occurrenceDates("monthly", "2026-01-01", "2026-03-31");
    expect(dates).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });

  it("clips yearly occurrences on leap days", () => {
    expect(occurrenceDates("yearly", "2024-02-29", "2026-03-01")).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
    ]);
  });

  it("rejects an end before the start", () => {
    expect(() => occurrenceDates("monthly", "2026-05-01", "2026-04-01")).toThrow(
      "END_BEFORE_START"
    );
  });

  it("keeps the anchor day when adding months", () => {
    expect(addMonthsClipped("2026-01-15", 1)).toBe("2026-02-15");
    expect(addMonthsClipped("2026-01-31", 1)).toBe("2026-02-28");
  });
});
