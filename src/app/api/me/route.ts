import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireSession } from "@/server/auth/guards";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { isLocale, defaultLocale } from "@/i18n/config";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireSession();
    const row = getDb()
      .select({ language: users.language })
      .from(users)
      .where(eq(users.id, context.user.userId))
      .get();
    const language = isLocale(row?.language) ? row.language : defaultLocale;
    return NextResponse.json({
      user: {
        id: context.user.userId,
        email: context.user.email,
        displayName: context.user.displayName,
      },
      membership: context.membership,
      language,
      languageSource: isLocale(row?.language) ? "account" : "default",
    });
  });
}
