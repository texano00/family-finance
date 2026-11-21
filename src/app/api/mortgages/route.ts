import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { createMortgage, listMortgages } from "@/server/services/mortgages";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    return NextResponse.json({ mortgages: listMortgages(getDb(), context.membership.familyId) });
  });
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const body = await request.json();
    const result = createMortgage(
      getDb(),
      {
        familyId: context.membership.familyId,
        currency: context.membership.currency,
        membershipId: context.membership.membershipId,
      },
      body
    );
    return NextResponse.json(result, { status: 201 });
  });
}
