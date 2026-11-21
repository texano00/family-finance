import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { logout } from "@/server/services/auth";
import { clearSessionCookie, getAuthContext } from "@/server/auth/session";

export async function POST() {
  return handleRoute(async () => {
    const context = await getAuthContext();
    if (context) {
      logout(getDb(), context.user.sessionId);
    }
    await clearSessionCookie();
    return new NextResponse(null, { status: 204 });
  });
}
