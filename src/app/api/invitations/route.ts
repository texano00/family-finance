import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireAdmin, requireFamily } from "@/server/auth/guards";
import { createInvitation, listInvitations } from "@/server/services/invitations";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    return NextResponse.json({ invitations: listInvitations(getDb(), context.membership.familyId) });
  });
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const context = await requireAdmin();
    const body = await request.json();
    const invitation = createInvitation(
      getDb(),
      { familyId: context.membership.familyId, membershipId: context.membership.membershipId },
      body
    );
    return NextResponse.json({ invitation, inviteUrl: invitation.inviteUrl }, { status: 201 });
  });
}
