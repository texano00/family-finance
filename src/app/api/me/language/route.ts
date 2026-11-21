import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { getAuthContext } from "@/server/auth/session";
import { isLocale, LOCALE_COOKIE, type Language } from "@/i18n/config";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

export async function PATCH(request: Request) {
  return handleRoute(async () => {
    const body = (await request.json().catch(() => ({}))) as { language?: unknown };
    if (!isLocale(body.language)) {
      return NextResponse.json(
        { error: { code: "UNSUPPORTED_LANGUAGE", message: "Unsupported language" } },
        { status: 422 }
      );
    }
    const language: Language = body.language;

    const context = await getAuthContext();
    if (context) {
      getDb()
        .update(users)
        .set({ language, updatedAt: new Date().toISOString() })
        .where(eq(users.id, context.user.userId))
        .run();
    }

    const store = await cookies();
    store.set(LOCALE_COOKIE, language, {
      httpOnly: false,
      sameSite: "lax",
      secure: (process.env.APP_URL ?? "").startsWith("https://"),
      path: "/",
      maxAge: 365 * 86_400,
    });

    return NextResponse.json({ language, persisted: Boolean(context) });
  });
}
