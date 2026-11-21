export const locales = ["it", "en"] as const;
export const defaultLocale = "en";
export type Language = (typeof locales)[number];

export function isLocale(value: unknown): value is Language {
  return value === "it" || value === "en";
}

export const LOCALE_COOKIE = "NEXT_LOCALE";

export function localeLabel(locale: Language): string {
  return locale === "it" ? "Italiano" : "English";
}
