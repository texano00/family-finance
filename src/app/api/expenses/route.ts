import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { createExpense, listExpenses } from "@/server/services/expenses";

export async function GET(request: Request) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const url = new URL(request.url);
    const result = listExpenses(getDb(), context.membership.familyId, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      kind: url.searchParams.get("kind") ?? undefined,
      manualOnly: url.searchParams.get("scope") === "manual",
      page: Number(url.searchParams.get("page") ?? 1),
      size: Number(url.searchParams.get("size") ?? 50),
    });
    return NextResponse.json({ ...result, currency: context.membership.currency });
  });
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const body = await request.json();
    const id = createExpense(
      getDb(),
      {
        familyId: context.membership.familyId,
        currency: context.membership.currency,
        membershipId: context.membership.membershipId,
      },
      body
    );
    return NextResponse.json({ id }, { status: 201 });
  });
}
