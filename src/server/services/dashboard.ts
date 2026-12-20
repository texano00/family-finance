import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { todayISO } from "@/lib/dates";
import { getBalances, type BalanceFilter, type Balances } from "./balances";

export interface DashboardTrendMember {
  membershipId: string;
  displayName: string;
  avatarUrl: string;
  paidMinor: number[];
  shareMinor: number[];
  cumulativeNetMinor: number[];
}

export interface DashboardTrend {
  months: string[];
  familySpendMinor: number[];
  familyExpenseMinor: number[];
  familyIncomeMinor: number[];
  members: DashboardTrendMember[];
}

export interface DashboardBreakevenItem {
  membershipId: string;
  displayName: string;
  currentNetMinor: number;
  monthlyDeltaMinor: number;
  breakevenMonth: string | null;
  monthsToBreakeven: number | null;
}

export interface DashboardBreakevenMember {
  membershipId: string;
  displayName: string;
  valuesMinor: number[];
}

export interface DashboardBreakeven {
  months: string[];
  historyCount: number;
  todayMonth: string;
  firstBreakevenMonth: string | null;
  items: DashboardBreakevenItem[];
  members: DashboardBreakevenMember[];
  horizonMonths: number;
}

export interface DashboardResult {
  currency: string;
  members: {
    membershipId: string;
    displayName: string;
    avatarUrl: string;
    paidMinor: number;
    owedMinor: number;
    netMinor: number;
  }[];
  byKind: { kind: string; amountMinor: number }[];
  trend: DashboardTrend;
  breakeven: DashboardBreakeven;
  check: { sumNetMinor: number };
}

const BREAKEVEN_HORIZON_MONTHS = 120;

function addMonthsMonth(month: string, offset: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

interface DeltaRow {
  month: string;
  id: string;
  total: number;
}

function buildBreakeven(
  db: AppDatabase,
  familyId: string,
  balances: Balances,
  trend: DashboardTrend,
  hasFilter: boolean,
  today: string,
  todayMonth: string
): DashboardBreakeven {
  const futureExpensePaid = db.all(
    sql`SELECT substr(e.expense_date, 1, 7) AS month, e.payer_membership_id AS id,
               SUM(e.amount_minor) AS total
        FROM expenses e
        WHERE e.family_id = ${familyId} AND e.expense_date > ${today}
        GROUP BY substr(e.expense_date, 1, 7), e.payer_membership_id`
  ) as unknown as DeltaRow[];
  const futureExpenseShare = db.all(
    sql`SELECT substr(e.expense_date, 1, 7) AS month, s.membership_id AS id,
               SUM(s.share_minor) AS total
        FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
        WHERE e.family_id = ${familyId} AND e.expense_date > ${today}
        GROUP BY substr(e.expense_date, 1, 7), s.membership_id`
  ) as unknown as DeltaRow[];
  const futureIncomePaid = db.all(
    sql`SELECT substr(o.occurrence_date, 1, 7) AS month, o.receiver_membership_id AS id,
               SUM(o.amount_minor) AS total
        FROM income_occurrences o
        WHERE o.family_id = ${familyId} AND o.occurrence_date > ${today}
        GROUP BY substr(o.occurrence_date, 1, 7), o.receiver_membership_id`
  ) as unknown as DeltaRow[];
  const futureIncomeShare = db.all(
    sql`SELECT substr(o.occurrence_date, 1, 7) AS month, s.membership_id AS id,
               SUM(s.share_minor) AS total
        FROM income_shares s JOIN income_occurrences o ON o.id = s.occurrence_id
        WHERE o.family_id = ${familyId} AND o.occurrence_date > ${today}
        GROUP BY substr(o.occurrence_date, 1, 7), s.membership_id`
  ) as unknown as DeltaRow[];

  const hasScheduledFuture =
    futureExpensePaid.length +
      futureExpenseShare.length +
      futureIncomePaid.length +
      futureIncomeShare.length >
    0;
  const futureDelta = new Map<string, number>();
  const addFuture = (rows: DeltaRow[], sign: number) => {
    for (const row of rows) {
      const key = `${row.month}|${row.id}`;
      futureDelta.set(key, (futureDelta.get(key) ?? 0) + sign * Number(row.total));
    }
  };
  addFuture(futureExpensePaid, 1);
  addFuture(futureExpenseShare, -1);
  addFuture(futureIncomePaid, -1);
  addFuture(futureIncomeShare, 1);

  let historyMonths: string[];
  const historyByMember = new Map<string, number[]>();
  if (!hasFilter && trend.months.length > 0) {
    historyMonths = [...trend.months];
    const lastMonth = historyMonths[historyMonths.length - 1];
    if (lastMonth < todayMonth) {
      let cursor = addMonthsMonth(lastMonth, 1);
      let guard = 0;
      while (cursor <= todayMonth && guard < 600) {
        historyMonths.push(cursor);
        cursor = addMonthsMonth(cursor, 1);
        guard += 1;
      }
    }
    for (const member of trend.members) {
      const values = [...member.cumulativeNetMinor];
      const fill = values.length > 0 ? values[values.length - 1] : 0;
      while (values.length < historyMonths.length) values.push(fill);
      historyByMember.set(member.membershipId, values.slice(0, historyMonths.length));
    }
  } else {
    historyMonths = [todayMonth];
    for (const member of balances.members) {
      historyByMember.set(member.membershipId, [member.netMinor]);
    }
  }

  const projectionMonths = Array.from({ length: BREAKEVEN_HORIZON_MONTHS }, (_, index) =>
    addMonthsMonth(todayMonth, index + 1)
  );
  const months = [...historyMonths, ...projectionMonths];

  const fallbackDelta = (membershipId: string): number => {
    const member = trend.members.find((entry) => entry.membershipId === membershipId);
    if (!member || trend.months.length === 0) return 0;
    const count = Math.min(3, trend.months.length);
    let sum = 0;
    for (let index = trend.months.length - count; index < trend.months.length; index += 1) {
      sum += member.paidMinor[index] - member.shareMinor[index];
    }
    return Math.round(sum / count);
  };

  const items: DashboardBreakevenItem[] = [];
  const members: DashboardBreakevenMember[] = [];
  for (const member of balances.members) {
    const currentNet = member.netMinor;
    const historical = historyByMember.get(member.membershipId) ?? [currentNet];
    const fallback = fallbackDelta(member.membershipId);
    let running = currentNet;
    let breakevenMonth: string | null = currentNet === 0 ? todayMonth : null;
    let monthsToBreakeven: number | null = currentNet === 0 ? 0 : null;
    let representativeDelta = 0;
    let foundDelta = false;
    const projected: number[] = [];
    for (let index = 0; index < projectionMonths.length; index += 1) {
      const month = projectionMonths[index];
      const delta = hasScheduledFuture
        ? futureDelta.get(`${month}|${member.membershipId}`) ?? 0
        : fallback;
      if (!foundDelta && delta !== 0) {
        representativeDelta = delta;
        foundDelta = true;
      }
      const previous = running;
      running += delta;
      if (breakevenMonth === null && currentNet !== 0) {
        const crossed =
          currentNet > 0
            ? previous > 0 && running <= 0
            : previous < 0 && running >= 0;
        if (crossed) {
          breakevenMonth = month;
          monthsToBreakeven = index + 1;
        }
      }
      projected.push(running);
    }
    items.push({
      membershipId: member.membershipId,
      displayName: member.displayName,
      currentNetMinor: currentNet,
      monthlyDeltaMinor: foundDelta ? representativeDelta : fallback,
      breakevenMonth,
      monthsToBreakeven,
    });
    members.push({
      membershipId: member.membershipId,
      displayName: member.displayName,
      valuesMinor: [...historical, ...projected],
    });
  }

  const nonZero = items.filter((item) => item.currentNetMinor !== 0);
  const firstBreakevenMonth =
    nonZero.length === 0
      ? todayMonth
      : nonZero
          .map((item) => item.breakevenMonth)
          .filter((month): month is string => Boolean(month))
          .sort()[0] ?? null;

  return {
    months,
    historyCount: historyMonths.length,
    todayMonth,
    firstBreakevenMonth,
    items,
    members,
    horizonMonths: BREAKEVEN_HORIZON_MONTHS,
  };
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
  const today = todayISO();
  const todayMonth = today.slice(0, 7);
  const actualTo = filter.to || today;
  const hasFilter = Boolean(
    filter.from || filter.to || (filter.kinds && filter.kinds.length > 0)
  );
  const balances = getBalances(db, familyId, currency, filter);
  const overallBalances = hasFilter ? getBalances(db, familyId, currency) : balances;

  const parts = [sql`e.family_id = ${familyId}`];
  if (filter.from) parts.push(sql`e.expense_date >= ${filter.from}`);
  parts.push(sql`e.expense_date <= ${actualTo}`);
  if (filter.kinds && filter.kinds.length > 0) {
    parts.push(sql`e.kind IN (${sql.join(filter.kinds.map((kind) => sql`${kind}`), sql`, `)})`);
  }
  const where = sql.join(parts, sql` AND `);

  const incomeParts = [sql`o.family_id = ${familyId}`];
  if (filter.from) incomeParts.push(sql`o.occurrence_date >= ${filter.from}`);
  incomeParts.push(sql`o.occurrence_date <= ${actualTo}`);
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

  const familyExpenseMinor = months.map((month) =>
    monthlyPaid
      .filter((row) => row.month === month)
      .reduce((sum, row) => sum + Number(row.total), 0)
  );
  const familyIncomeMinor = months.map((month) => monthlyIncomeTotal.get(month) ?? 0);
  const familySpendMinor = familyExpenseMinor.map(
    (expense, index) => expense - (familyIncomeMinor[index] ?? 0)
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
      avatarUrl: member.avatarUrl,
      paidMinor,
      shareMinor,
      cumulativeNetMinor,
    };
  });

  const trend: DashboardTrend = {
    months,
    familySpendMinor,
    familyExpenseMinor,
    familyIncomeMinor,
    members: trendMembers,
  };
  const breakeven = buildBreakeven(
    db,
    familyId,
    overallBalances,
    trend,
    hasFilter,
    today,
    todayMonth
  );

  return {
    currency,
    members: balances.members
      .filter((member) => member.status === "active")
      .map((member) => ({
        membershipId: member.membershipId,
        displayName: member.displayName,
        avatarUrl: member.avatarUrl,
        paidMinor: member.paidMinor,
        owedMinor: member.owedMinor,
        netMinor: member.netMinor,
      })),
    byKind: byKind.map((row) => ({ kind: row.kind, amountMinor: Number(row.amountMinor) })),
    trend,
    breakeven,
    check: { sumNetMinor: balances.sumNetMinor },
  };
}
