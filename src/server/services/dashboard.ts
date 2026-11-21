import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { getBalances, type BalanceFilter } from "./balances";

export interface DashboardResult {
  currency: string;
  members: {
    membershipId: string;
    displayName: string;
    paidMinor: number;
    owedMinor: number;
    netMinor: number;
  }[];
  byKind: { kind: string; amountMinor: number }[];
  check: { sumNetMinor: number };
}

export function getDashboard(
  db: AppDatabase,
  familyId: string,
  currency: string,
  filter: BalanceFilter = {}
): DashboardResult {
  const balances = getBalances(db, familyId, currency, filter);

  const parts = [sql`e.family_id = ${familyId}`];
  if (filter.from) parts.push(sql`e.expense_date >= ${filter.from}`);
  if (filter.to) parts.push(sql`e.expense_date <= ${filter.to}`);
  if (filter.kinds && filter.kinds.length > 0) {
    parts.push(sql`e.kind IN (${sql.join(filter.kinds.map((kind) => sql`${kind}`), sql`, `)})`);
  }
  const where = sql.join(parts, sql` AND `);

  const byKind = db.all(
    sql`SELECT e.kind AS kind, SUM(e.amount_minor) AS amountMinor
        FROM expenses e WHERE ${where} GROUP BY e.kind ORDER BY e.kind`
  ) as unknown as { kind: string; amountMinor: number }[];

  return {
    currency,
    members: balances.members
      .filter((member) => member.status === "active")
      .map((member) => ({
        membershipId: member.membershipId,
        displayName: member.displayName,
        paidMinor: member.paidMinor,
        owedMinor: member.owedMinor,
        netMinor: member.netMinor,
      })),
    byKind: byKind.map((row) => ({ kind: row.kind, amountMinor: Number(row.amountMinor) })),
    check: { sumNetMinor: balances.sumNetMinor },
  };
}
