const EXPONENTS: Record<string, number> = {
  BHD: 3,
  CLF: 4,
  IDR: 0,
  JPY: 0,
  JOD: 3,
  KRW: 0,
  KWD: 3,
  OMR: 3,
  PYG: 0,
  TND: 3,
  VND: 0,
  ISK: 0,
  HUF: 2,
};

export const COMMON_CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "PLN", "JPY"] as const;

export function isValidCurrencyCode(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}

export function minorUnitExponent(code: string): number {
  if (!isValidCurrencyCode(code)) throw new Error("INVALID_CURRENCY");
  return EXPONENTS[code] ?? 2;
}
