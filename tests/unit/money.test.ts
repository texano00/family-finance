import { describe, expect, it } from "vitest";
import {
  allocateEqual,
  allocatePercentages,
  formatMoney,
  minorToDecimalString,
  parseMoney,
} from "@/lib/money";

describe("money", () => {
  it("parses exact minor units for the currency exponent", () => {
    expect(parseMoney("12.34", "EUR")).toBe(1234);
    expect(parseMoney("12,34", "EUR")).toBe(1234);
    expect(parseMoney("100", "EUR")).toBe(10000);
    expect(parseMoney("100", "JPY")).toBe(100);
  });

  it("rejects excess precision and malformed input", () => {
    expect(() => parseMoney("1.234", "EUR")).toThrow("INVALID_AMOUNT_PRECISION");
    expect(() => parseMoney("abc", "EUR")).toThrow("INVALID_AMOUNT");
  });

  it("converts minor units to a decimal string without floats", () => {
    expect(minorToDecimalString(1234, "EUR")).toBe("12.34");
    expect(minorToDecimalString(-5, "EUR")).toBe("-0.05");
    expect(minorToDecimalString(100, "JPY")).toBe("100");
  });

  it("formats with the currency, not the locale currency", () => {
    expect(formatMoney(123456, "EUR", "it")).toContain("€");
    expect(formatMoney(123456, "USD", "en")).toContain("$");
  });

  it("allocates equal shares summing exactly to the total", () => {
    expect(allocateEqual(100, 3)).toEqual([34, 33, 33]);
    expect(allocateEqual(100, 3).reduce((a, b) => a + b, 0)).toBe(100);
    expect(allocateEqual(90, 3)).toEqual([30, 30, 30]);
  });

  it("allocates percentages summing exactly to the total", () => {
    const shares = allocatePercentages(100, [33.33, 33.33, 33.34]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    expect(allocatePercentages(10000, [50, 50])).toEqual([5000, 5000]);
  });
});
