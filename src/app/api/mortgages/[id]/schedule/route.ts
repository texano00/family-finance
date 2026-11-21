import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getMortgageSchedule } from "@/server/services/mortgages";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    return NextResponse.json(getMortgageSchedule(getDb(), context.membership.familyId, id));
  });
}
