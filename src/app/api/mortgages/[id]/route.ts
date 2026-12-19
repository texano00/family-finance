import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { cancelMortgage, deleteMortgage, updateMortgage } from "@/server/services/mortgages";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    updateMortgage(
      getDb(),
      {
        familyId: context.membership.familyId,
        currency: context.membership.currency,
        membershipId: context.membership.membershipId,
      },
      id,
      await request.json()
    );
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    const mode = new URL(request.url).searchParams.get("mode");
    if (mode === "cancel") {
      cancelMortgage(getDb(), context.membership.familyId, id);
    } else {
      deleteMortgage(getDb(), context.membership.familyId, id);
    }
    return new NextResponse(null, { status: 204 });
  });
}
