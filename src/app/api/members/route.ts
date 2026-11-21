import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { listFamilyDirectory } from "@/server/services/members";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    const directory = listFamilyDirectory(getDb(), context.membership.familyId);
    return NextResponse.json({
      members: directory.members,
      invitations: directory.invitations,
      currentMembershipId: context.membership.membershipId,
      currentRole: context.membership.role,
    });
  });
}
