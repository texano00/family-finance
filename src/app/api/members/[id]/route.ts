import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireAdmin } from "@/server/auth/guards";
import { changeRole, removeMember } from "@/server/services/members";

const bodySchema = z.object({ role: z.enum(["admin", "member"]) });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireAdmin();
    const { id } = await params;
    const { role } = bodySchema.parse(await request.json());
    changeRole(getDb(), context.membership.familyId, id, role);
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireAdmin();
    const { id } = await params;
    removeMember(getDb(), context.membership.familyId, id);
    return new NextResponse(null, { status: 204 });
  });
}
