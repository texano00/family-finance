import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { deleteExpense, getExpense, updateExpense } from "@/server/services/expenses";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    return NextResponse.json({
      expense: getExpense(getDb(), context.membership.familyId, id),
    });
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    updateExpense(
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
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    deleteExpense(getDb(), context.membership.familyId, id);
    return new NextResponse(null, { status: 204 });
  });
}
