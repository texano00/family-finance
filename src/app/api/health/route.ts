import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";

export async function GET() {
  try {
    getDb().get(sql`SELECT 1 AS ok`);
    return NextResponse.json(
      { status: "ok", checks: { database: "ok" } },
      { headers: { "cache-control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", checks: { database: "unavailable" } },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
