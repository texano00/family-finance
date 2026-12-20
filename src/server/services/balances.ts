import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { todayISO } from "@/lib/dates";
import { gravatarUrl } from "@/lib/avatar";

export interface BalanceFilter {
  from?: string;
  to?: string;
  kinds?: string[];
}

export interface MemberBalance {
  membershipId: string;
  displayName: string;
  avatarUrl: string;
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
  status: "active" | "removed";
}

export interface Balances {
  currency: string;
  members: MemberBalance[];
  sumNetMinor: number;
}

interface AggRow {
  id: string;
  total: number;
}

function expenseConditions(familyId: string, filter: BalanceFilter) {
  const parts = [sql`e.family_id = ${familyId}`];
  if (filter.from) parts.push(sql`e.expense_date >= ${filter.from}`);
  // Balances reflect actual money moved as of today; future scheduled rows are excluded.
  parts.push(sql`e.expense_date <= ${filter.to || todayISO()}`);
  if (filter.kinds && filter.kinds.length > 0) {
    parts.push(sql`e.kind IN (${sql.join(filter.kinds.map((kind) => sql`${kind}`), sql`, `)})`);
  }
  return sql.join(parts, sql` AND `);
}

function incomeConditions(familyId: string, filter: BalanceFilter) {
  if (filter.kinds && filter.kinds.length > 0 && !filter.kinds.includes("income")) return null;
  const parts = [sql`o.family_id = ${familyId}`];
  if (filter.from) parts.push(sql`o.occurrence_date >= ${filter.from}`);
  parts.push(sql`o.occurrence_date <= ${filter.to || todayISO()}`);
  return sql.join(parts, sql` AND `);
}

/**
 * Balances are derived, never stored. Income received by a member lowers what they paid into the
 * family (paid -= received) and income shares lower what beneficiaries owe (owed -= share), so the
 * zero-sum invariant is preserved. The check enforces INV-2 and throws instead of returning
 * inconsistent figures.
 */
export function getBalances(
  db: AppDatabase,
  familyId: string,
  currency: string,
  filter: BalanceFilter = {}
): Balances {
  const where = expenseConditions(familyId, filter);
  const incomeWhere = incomeConditions(familyId, filter);

  const paidRows = db.all(
    sql`SELECT e.payer_membership_id AS id, SUM(e.amount_minor) AS total
        FROM expenses e WHERE ${where} GROUP BY e.payer_membership_id`
  ) as unknown as AggRow[];

  const owedRows = db.all(
    sql`SELECT s.membership_id AS id, SUM(s.share_minor) AS total
        FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
        WHERE ${where} GROUP BY s.membership_id`
  ) as unknown as AggRow[];

  const incomePaidRows = incomeWhere
    ? (db.all(
        sql`SELECT o.receiver_membership_id AS id, SUM(o.amount_minor) AS total
            FROM income_occurrences o WHERE ${incomeWhere} GROUP BY o.receiver_membership_id`
      ) as unknown as AggRow[])
    : [];

  const incomeOwedRows = incomeWhere
    ? (db.all(
        sql`SELECT s.membership_id AS id, SUM(s.share_minor) AS total
            FROM income_shares s JOIN income_occurrences o ON o.id = s.occurrence_id
            WHERE ${incomeWhere} GROUP BY s.membership_id`
      ) as unknown as AggRow[])
    : [];

  const memberRows = db.all(
    sql`SELECT m.id AS id, u.display_name AS displayName, u.email AS email, m.status AS status
        FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.family_id = ${familyId} ORDER BY m.joined_at ASC`
  ) as unknown as { id: string; displayName: string; email: string; status: string }[];

  const paid = new Map(paidRows.map((row) => [row.id, Number(row.total)]));
  for (const row of incomePaidRows) {
    paid.set(row.id, (paid.get(row.id) ?? 0) - Number(row.total));
  }
  const owed = new Map(owedRows.map((row) => [row.id, Number(row.total)]));
  for (const row of incomeOwedRows) {
    owed.set(row.id, (owed.get(row.id) ?? 0) - Number(row.total));
  }

  const seen = new Set(memberRows.map((row) => row.id));
  const members: MemberBalance[] = memberRows.map((row) => {
    const paidMinor = paid.get(row.id) ?? 0;
    const owedMinor = owed.get(row.id) ?? 0;
    return {
      membershipId: row.id,
      displayName: row.displayName,
      avatarUrl: gravatarUrl(row.email, 80),
      paidMinor,
      owedMinor,
      netMinor: paidMinor - owedMinor,
      status: row.status === "active" ? "active" : "removed",
    };
  });

  // Former members with historical shares keep a balance row even if the membership is removed.
  for (const [id, paidMinor] of paid.entries()) {
    if (!seen.has(id)) {
      members.push({
        membershipId: id,
        displayName: "Former member",
        avatarUrl: "",
        paidMinor,
        owedMinor: owed.get(id) ?? 0,
        netMinor: paidMinor - (owed.get(id) ?? 0),
        status: "removed",
      });
    }
  }

  const sumNetMinor = members.reduce((sum, member) => sum + member.netMinor, 0);
  if (sumNetMinor !== 0) {
    throw new Error(`BALANCE_INVARIANT_VIOLATED:${sumNetMinor}`);
  }

  return { currency, members, sumNetMinor };
}
