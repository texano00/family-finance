import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { getAuthContext, setSessionCookie } from "@/server/auth/session";
import { acceptInvitation } from "@/server/services/invitations";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const { id: token } = await params;
    const body = await request.json().catch(() => ({}));
    const context = await getAuthContext();
    const result = await acceptInvitation(
      getDb(),
      token,
      body,
      context?.user.userId
    );
    if (result.sessionId) await setSessionCookie(result.sessionId);
    return NextResponse.json({ userId: result.userId, familyId: result.familyId }, { status: 201 });
  });
}
