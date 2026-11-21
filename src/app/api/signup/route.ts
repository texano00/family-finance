import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { signup } from "@/server/services/auth";
import { setSessionCookie } from "@/server/auth/session";

export async function POST(request: Request) {
  return handleRoute(async () => {
    const body = await request.json();
    const result = await signup(getDb(), body);
    await setSessionCookie(result.sessionId);
    return NextResponse.json({ userId: result.userId }, { status: 201 });
  });
}
