import { describe, expect, it } from "vitest";
import { isRelativePeriod, resolveDateRange } from "@/lib/periods";

describe("relative date periods", () => {
  const today = "2026-12-20";

  it("recognizes supported period identifiers", () => {
    expect(isRelativePeriod("this_month")).toBe(true);
    expect(isRelativePeriod("last_3_months")).toBe(true);
    expect(isRelativePeriod("all")).toBe(true);
    expect(isRelativePeriod("")).toBe(false);
    expect(isRelativePeriod("yesterday")).toBe(false);
  });

  it("resolves calendar-based periods", () => {
    expect(resolveDateRange("this_month", "2020-01-01", "2020-01-02", today)).toEqual({
      from: "2026-12-01",
      to: "2026-12-20",
    });
    expect(resolveDateRange("last_month", undefined, undefined, today)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(resolveDateRange("last_3_months", undefined, undefined, today)).toEqual({
      from: "2026-09-20",
      to: "2026-12-20",
    });
    expect(resolveDateRange("this_year", undefined, undefined, today)).toEqual({
      from: "2026-01-01",
      to: "2026-12-20",
    });
    expect(resolveDateRange("last_year", undefined, undefined, today)).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
    });
  });

  it("falls back to absolute dates when no relative period is selected", () => {
    expect(resolveDateRange(undefined, "2026-01-01", "2026-01-31", today)).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(resolveDateRange("all", "2026-01-01", "", today)).toEqual({
      from: "2026-01-01",
      to: undefined,
    });
  });
});
