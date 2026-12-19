import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { getBalances, type BalanceFilter } from "./balances";

export interface DashboardTrendMember {
  membershipId: string;
  displayName: string;
  paidMinor: number[];
  shareMinor: number[];
  cumulativeNetMinor: number[];
}

export interface DashboardTrend {
  months: string[];
  familySpendMinor: number[];
  members: DashboardTrendMember[];
}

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
  trend: DashboardTrend;
  check: { sumNetMinor: number };
}

function monthSequence(start: string, end: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end) || start > end) return [];
  const months: string[] = [];
  let [year, month] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  let guard = 0;
  while ((year < endYear || (year === endYear && month <= endMonth)) && guard < 600) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard += 1;
  }
  return months;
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

  const incomeParts = [sql`o.family_id = ${familyId}`];
  if (filter.from) incomeParts.push(sql`o.occurrence_date >= ${filter.from}`);
  if (filter.to) incomeParts.push(sql`o.occurrence_date <= ${filter.to}`);
  const includeIncome =
    !filter.kinds || filter.kinds.length === 0 || filter.kinds.includes("income");
  const incomeWhere = includeIncome ? sql.join(incomeParts, sql` AND `) : null;

  const byKind = incomeWhere
    ? (db.all(
        sql`SELECT kind, SUM(amountMinor) AS amountMinor FROM (
              SELECT e.kind AS kind, e.amount_minor AS amountMinor
              FROM expenses e WHERE ${where}
              UNION ALL
              SELECT 'income' AS kind, -o.amount_minor AS amountMinor
              FROM income_occurrences o WHERE ${incomeWhere}
            ) GROUP BY kind ORDER BY kind`
      ) as unknown as { kind: string; amountMinor: number }[])
    : (db.all(
        sql`SELECT e.kind AS kind, SUM(e.amount_minor) AS amountMinor
            FROM expenses e WHERE ${where} GROUP BY e.kind ORDER BY e.kind`
      ) as unknown as { kind: string; amountMinor: number }[]);

  const monthlyPaid = db.all(
    sql`SELECT substr(e.expense_date, 1, 7) AS month, e.payer_membership_id AS id,
               SUM(e.amount_minor) AS total
        FROM expenses e WHERE ${where}
        GROUP BY substr(e.expense_date, 1, 7), e.payer_membership_id`
  ) as unknown as { month: string; id: string; total: number }[];

  const monthlyShare = db.all(
    sql`SELECT substr(e.expense_date, 1, 7) AS month, s.membership_id AS id,
               SUM(s.share_minor) AS total
        FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
        WHERE ${where}
        GROUP BY substr(e.expense_date, 1, 7), s.membership_id`
  ) as unknown as { month: string; id: string; total: number }[];

  const monthlyIncomePaid = incomeWhere
    ? (db.all(
        sql`SELECT substr(o.occurrence_date, 1, 7) AS month, o.receiver_membership_id AS id,
                   SUM(o.amount_minor) AS total
            FROM income_occurrences o WHERE ${incomeWhere}
            GROUP BY substr(o.occurrence_date, 1, 7), o.receiver_membership_id`
      ) as unknown as { month: string; id: string; total: number }[])
    : [];

  const monthlyIncomeShare = incomeWhere
    ? (db.all(
        sql`SELECT substr(o.occurrence_date, 1, 7) AS month, s.membership_id AS id,
                   SUM(s.share_minor) AS total
            FROM income_shares s JOIN income_occurrences o ON o.id = s.occurrence_id
            WHERE ${incomeWhere}
            GROUP BY substr(o.occurrence_date, 1, 7), s.membership_id`
      ) as unknown as { month: string; id: string; total: number }[])
    : [];

  const boundsRow = incomeWhere
    ? (db.all(
        sql`SELECT MIN(substr(d, 1, 7)) AS minMonth, MAX(substr(d, 1, 7)) AS maxMonth FROM (
              SELECT e.expense_date AS d FROM expenses e WHERE ${where}
              UNION ALL
              SELECT o.occurrence_date AS d FROM income_occurrences o WHERE ${incomeWhere}
            )`
      )[0] as unknown as { minMonth: string | null; maxMonth: string | null } | undefined)
    : (db.all(
        sql`SELECT MIN(substr(e.expense_date, 1, 7)) AS minMonth,
                   MAX(substr(e.expense_date, 1, 7)) AS maxMonth
            FROM expenses e WHERE ${where}`
      )[0] as unknown as { minMonth: string | null; maxMonth: string | null } | undefined);

  const rangeStart = filter.from ? filter.from.slice(0, 7) : boundsRow?.minMonth ?? null;
  const rangeEnd = filter.to ? filter.to.slice(0, 7) : boundsRow?.maxMonth ?? null;
  const months = rangeStart && rangeEnd ? monthSequence(rangeStart, rangeEnd) : [];

  // Simple lookup helpers keep the aggregation readable and avoid nested optional chains.
  const paidLookup = new Map(monthlyPaid.map((row) => [`${row.month}|${row.id}`, Number(row.total)]));
  for (const row of monthlyIncomePaid) {
    const key = `${row.month}|${row.id}`;
    paidLookup.set(key, (paidLookup.get(key) ?? 0) - Number(row.total));
  }
  const shareLookup = new Map(
    monthlyShare.map((row) => [`${row.month}|${row.id}`, Number(row.total)])
  );
  for (const row of monthlyIncomeShare) {
    const key = `${row.month}|${row.id}`;
    shareLookup.set(key, (shareLookup.get(key) ?? 0) - Number(row.total));
  }
  const monthlyIncomeTotal = new Map<string, number>();
  for (const row of monthlyIncomePaid) {
    monthlyIncomeTotal.set(row.month, (monthlyIncomeTotal.get(row.month) ?? 0) + Number(row.total));
  }

  const familySpendMinor = months.map(
    (month) =>
      monthlyPaid
        .filter((row) => row.month === month)
        .reduce((sum, row) => sum + Number(row.total), 0) -
      (monthlyIncomeTotal.get(month) ?? 0)
  );

  const trendMembers: DashboardTrendMember[] = balances.members.map((member) => {
    const paidMinor = months.map(
      (month) => paidLookup.get(`${month}|${member.membershipId}`) ?? 0
    );
    const shareMinor = months.map(
      (month) => shareLookup.get(`${month}|${member.membershipId}`) ?? 0
    );
    let running = 0;
    const cumulativeNetMinor = months.map((_, index) => {
      running += paidMinor[index] - shareMinor[index];
      return running;
    });
    return {
      membershipId: member.membershipId,
      displayName: member.displayName,
      paidMinor,
      shareMinor,
      cumulativeNetMinor,
    };
  });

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
    trend: {
      months,
      familySpendMinor,
      members: trendMembers,
    },
    check: { sumNetMinor: balances.sumNetMinor },
  };
}
