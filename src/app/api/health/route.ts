import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { getAppVersion } from "@/lib/version";

export async function GET() {
  const version = getAppVersion();
  try {
    getDb().get(sql`SELECT 1 AS ok`);
    return NextResponse.json(
      { status: "ok", checks: { database: "ok" }, version },
      { headers: { "cache-control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", checks: { database: "unavailable" }, version },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
