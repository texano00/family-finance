import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute, HttpError } from "@/server/http/errors";
import { login } from "@/server/services/auth";
import { setSessionCookie } from "@/server/auth/session";

export async function POST(request: Request) {
  return handleRoute(async () => {
    const body = await request.json();
    try {
      const result = await login(getDb(), body);
      await setSessionCookie(result.sessionId);
      return NextResponse.json({ userId: result.userId });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(401, "INVALID_CREDENTIALS");
    }
  });
}
