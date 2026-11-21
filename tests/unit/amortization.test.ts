import { describe, expect, it } from "vitest";
import { buildSchedule, monthlyRateFromTaeg, summarizeSchedule } from "@/server/services/amortization";

describe("amortization", () => {
  it("computes an effective monthly rate from TAEG", () => {
    const rate = monthlyRateFromTaeg(600).toNumber();
    expect(rate).toBeGreaterThan(0.0048);
    expect(rate).toBeLessThan(0.005);
    expect(monthlyRateFromTaeg(0).toNumber()).toBe(0);
  });

  it("French: principal parts sum exactly to the principal", () => {
    const rows = buildSchedule({
      principalMinor: 10_000_000,
      taegBp: 600,
      termMonths: 240,
      firstDueDate: "2026-01-01",
      plan: "french",
    });
    expect(rows).toHaveLength(240);
    const summary = summarizeSchedule(rows);
    expect(summary.principalMinor).toBe(10_000_000);
    expect(summary.interestMinor).toBeGreaterThan(0);
    expect(Math.abs(rows[0].totalMinor - rows[1].totalMinor)).toBeLessThan(100);
  });

  it("Italian: constant principal with decreasing installments", () => {
    const rows = buildSchedule({
      principalMinor: 120_000,
      taegBp: 300,
      termMonths: 12,
      firstDueDate: "2026-01-01",
      plan: "italian",
    });
    expect(summarizeSchedule(rows).principalMinor).toBe(120_000);
    expect(rows[0].principalMinor).toBe(10_000);
    expect(rows[11].principalMinor).toBe(10_000);
    expect(rows[0].totalMinor).toBeGreaterThan(rows[11].totalMinor);
  });

  it("zero TAEG produces principal-only installments", () => {
    const rows = buildSchedule({
      principalMinor: 1200,
      taegBp: 0,
      termMonths: 12,
      firstDueDate: "2026-01-01",
      plan: "french",
    });
    expect(rows.every((row) => row.interestMinor === 0)).toBe(true);
    expect(summarizeSchedule(rows).principalMinor).toBe(1200);
  });

  it("absorbs rounding residual in the final installment", () => {
    const rows = buildSchedule({
      principalMinor: 1000,
      taegBp: 1234,
      termMonths: 7,
      firstDueDate: "2026-01-01",
      plan: "french",
    });
    expect(summarizeSchedule(rows).principalMinor).toBe(1000);
    expect(rows[6].principalMinor).toBeGreaterThan(0);
  });
});
