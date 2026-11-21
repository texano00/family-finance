import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireAdmin } from "@/server/auth/guards";
import { revokeInvitation } from "@/server/services/invitations";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireAdmin();
    const { id } = await params;
    revokeInvitation(getDb(), context.membership.familyId, id);
    return new NextResponse(null, { status: 204 });
  });
}
