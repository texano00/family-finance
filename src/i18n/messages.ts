import en from "../../messages/en.json";
import it from "../../messages/it.json";
import { defaultLocale, isLocale, type Language } from "./config";

export const catalogs = { en, it } as const;

export function getMessage(locale: string, path: string): string {
  const selected: Language = isLocale(locale) ? locale : defaultLocale;
  const parts = path.split(".");
  let current: unknown = catalogs[selected];
  for (const part of parts) {
    if (typeof current !== "object" || current === null) return path;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : path;
}

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  );
}
