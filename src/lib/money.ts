import { minorUnitExponent } from "@/lib/currencies";

export type Minor = number;

export function assertSafeMinor(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Unsafe monetary value: ${value}`);
  }
  return value;
}

/** Parses a decimal string into exact minor units. Accepts "." or "," as separator. */
export function parseMoney(input: string, currency: string): Minor {
  const exponent = minorUnitExponent(currency);
  const cleaned = input.trim().replace(/\s/g, "");
  if (!/^-?\d+([.,]\d{1,4})?$/.test(cleaned)) {
    throw new Error("INVALID_AMOUNT");
  }
  const normalized = cleaned.replace(",", ".");
  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [intPart, fracPart = ""] = unsigned.split(".");
  if (fracPart.length > exponent) {
    throw new Error("INVALID_AMOUNT_PRECISION");
  }
  const padded = fracPart.padEnd(exponent, "0");
  const minor = Number(intPart) * 10 ** exponent + Number(padded || "0");
  return assertSafeMinor(negative ? -minor : minor);
}

/** Converts minor units to a plain decimal string without floating point arithmetic. */
export function minorToDecimalString(minor: Minor, currency: string): string {
  const exponent = minorUnitExponent(currency);
  const sign = minor < 0 ? "-" : "";
  const absolute = Math.abs(assertSafeMinor(minor));
  if (exponent === 0) return `${sign}${absolute}`;
  const divisor = 10 ** exponent;
  const intPart = Math.floor(absolute / divisor);
  const fracPart = String(absolute % divisor).padStart(exponent, "0");
  return `${sign}${intPart}.${fracPart}`;
}

export function formatMoney(minor: Minor, currency: string, locale = "en"): string {
  const value = Number(minorToDecimalString(minor, currency));
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(value);
}

export function sumMinor(values: Minor[]): Minor {
  return assertSafeMinor(values.reduce((total, value) => total + value, 0));
}

/**
 * Splits `total` into `count` equal parts using the largest-remainder method.
 * The returned array always sums exactly to `total`.
 */
export function allocateEqual(total: Minor, count: number): Minor[] {
  if (!Number.isInteger(count) || count <= 0) throw new Error("INVALID_PARTICIPANT_COUNT");
  assertSafeMinor(total);
  const base = Math.floor(total / count);
  let remainder = total - base * count;
  const shares: Minor[] = [];
  for (let index = 0; index < count; index += 1) {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    shares.push(base + extra);
  }
  return shares;
}

/**
 * Converts percentages (up to two decimals each) into exact amounts summing to `total`.
 * Uses the largest-remainder method; ties keep the original order.
 */
export function allocatePercentages(total: Minor, percentages: number[]): Minor[] {
  assertSafeMinor(total);
  const basisPoints = percentages.map((value) => Math.round(value * 100));
  if (basisPoints.some((value) => value < 0)) throw new Error("NEGATIVE_SHARE");
  const scale = 10_000;
  const raw = basisPoints.map((value) => (total * value) / scale);
  const floors = raw.map((value) => Math.floor(value));
  let remainder = total - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const result = [...floors];
  let cursor = 0;
  while (remainder > 0) {
    result[order[cursor % order.length].index] += 1;
    remainder -= 1;
    cursor += 1;
  }
  return result;
}

export function assertExactSum(shares: Minor[], total: Minor): void {
  if (sumMinor(shares) !== total) throw new Error("SHARE_SUM_MISMATCH");
}
