import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { createRecurring, listRecurring } from "@/server/services/recurring";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    return NextResponse.json({ groups: listRecurring(getDb(), context.membership.familyId) });
  });
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const body = await request.json();
    const result = createRecurring(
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
