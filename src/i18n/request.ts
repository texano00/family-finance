import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { eq } from "drizzle-orm";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Language } from "./config";
import { getDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";

function localeFromAcceptLanguage(value: string | null): Language | null {
  if (!value) return null;
  const primary = value.split(",")[0]?.trim().toLowerCase() ?? "";
  if (primary.startsWith("it")) return "it";
  if (primary.startsWith("en")) return "en";
  return null;
}

function accountLanguage(sessionId: string | undefined): Language | null {
  if (!sessionId) return null;
  try {
    const row = getDb()
      .select({ language: users.language })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.id, sessionId))
      .get();
    return isLocale(row?.language) ? row.language : null;
  } catch {
    return null;
  }
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sid")?.value;
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;

  const locale =
    accountLanguage(sessionId) ??
    (isLocale(cookieLocale) ? cookieLocale : null) ??
    localeFromAcceptLanguage((await headers()).get("accept-language")) ??
    defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
