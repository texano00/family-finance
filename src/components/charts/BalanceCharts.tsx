"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ChartMember {
  membershipId: string;
  displayName: string;
  avatarUrl: string;
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
}

export interface ChartTrendMember {
  membershipId: string;
  displayName: string;
  avatarUrl: string;
  paidMinor: number[];
  shareMinor: number[];
  cumulativeNetMinor: number[];
}

export interface ChartTrend {
  months: string[];
  familySpendMinor: number[];
  familyExpenseMinor: number[];
  familyIncomeMinor: number[];
  members: ChartTrendMember[];
}

export interface ChartKind {
  kind: string;
  amountMinor: number;
}

export interface ChartBreakevenItem {
  membershipId: string;
  displayName: string;
  currentNetMinor: number;
  monthlyDeltaMinor: number;
  breakevenMonth: string | null;
  monthsToBreakeven: number | null;
}

export interface ChartBreakevenMember {
  membershipId: string;
  displayName: string;
  valuesMinor: number[];
}

export interface ChartBreakeven {
  months: string[];
  historyCount: number;
  todayMonth: string;
  firstBreakevenMonth: string | null;
  items: ChartBreakevenItem[];
  members: ChartBreakevenMember[];
  horizonMonths: number;
}

const PALETTE = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#14b8a6",
  "#ec4899",
];

export function BalanceCharts({
  members,
  trend,
  breakeven,
  byKind,
  exponent,
  currency,
}: {
  members: ChartMember[];
  trend: ChartTrend;
  breakeven: ChartBreakeven;
  byKind: ChartKind[];
  exponent: number;
  currency: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [hiddenMembers, setHiddenMembers] = useState<Record<string, boolean>>({});
  const divisor = 10 ** exponent;
  const format = (minor: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / divisor);
  const tooltipFormatter = (value: unknown) => format(Number(value ?? 0) * divisor);
  const kindLabel = (kind: string) =>
    kind === "one_time"
      ? t("dashboard.oneTime")
      : kind === "recurring"
        ? t("dashboard.recurringShort")
        : kind === "income"
          ? t("dashboard.incomeShort")
          : t("dashboard.mortgageShort");

  const toggleMember = (membershipId: string) => {
    setHiddenMembers((previous) => ({
      ...previous,
      [membershipId]: !previous[membershipId],
    }));
  };
  const showAllMembers = () => setHiddenMembers({});
  const isHidden = (membershipId: string) => Boolean(hiddenMembers[membershipId]);
  const anyHidden = Object.values(hiddenMembers).some(Boolean);
  const colorFor = (membershipId: string) => {
    const index = trend.members.findIndex((member) => member.membershipId === membershipId);
    return PALETTE[(index >= 0 ? index : 0) % PALETTE.length];
  };
  const monthLabel = (month: string) => {
    const date = new Date(`${month}-01T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return month;
    return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(
      date
    );
  };
  const renderMemberLegend = (
    list: { membershipId: string; displayName: string }[]
  ) => (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {list.map((member) => {
        const hidden = isHidden(member.membershipId);
        return (
          <button
            key={member.membershipId}
            type="button"
            title={t("dashboard.legendToggle")}
            aria-pressed={!hidden}
            onClick={() => toggleMember(member.membershipId)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              hidden
                ? "border-slate-200 bg-white text-slate-400 line-through"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: hidden ? "#cbd5e1" : colorFor(member.membershipId) }}
            />
            {member.displayName}
          </button>
        );
      })}
      {anyHidden ? (
        <button
          type="button"
          onClick={showAllMembers}
          className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          {t("dashboard.showAll")}
        </button>
      ) : null}
    </div>
  );

  const visibleMembers = members.filter((member) => !isHidden(member.membershipId));
  const visibleTrendMembers = trend.members.filter((member) => !isHidden(member.membershipId));
  const visibleBreakevenMembers = breakeven.members.filter(
    (member) => !isHidden(member.membershipId)
  );
  const paidOwed = visibleMembers.map((member) => ({
    name: member.displayName,
    paid: member.paidMinor / divisor,
    owed: member.owedMinor / divisor,
  }));
  const net = visibleMembers.map((member) => ({
    name: member.displayName,
    net: member.netMinor / divisor,
  }));
  const familyTrend = trend.months.map((month, index) => ({
    month,
    spend: trend.familySpendMinor[index] / divisor,
  }));
  const incomeExpenseData = trend.months.map((month, index) => ({
    month,
    expenses: (trend.familyExpenseMinor[index] ?? 0) / divisor,
    income: (trend.familyIncomeMinor[index] ?? 0) / divisor,
  }));
  const memberTrendData = trend.months.map((month, index) => {
    const point: Record<string, string | number> = { month };
    for (const member of trend.members) {
      point[member.membershipId] = member.paidMinor[index] / divisor;
    }
    return point;
  });
  const balanceTrendData = trend.months.map((month, index) => {
    const point: Record<string, string | number> = { month };
    for (const member of trend.members) {
      point[member.membershipId] = member.cumulativeNetMinor[index] / divisor;
    }
    return point;
  });
  const breakevenData = breakeven.months.map((month, index) => {
    const point: Record<string, string | number> = { month };
    for (const member of breakeven.members) {
      point[member.membershipId] = member.valuesMinor[index] / divisor;
    }
    return point;
  });
  const kindData = byKind.map((row) => ({
    name: kindLabel(row.kind),
    amount: row.amountMinor / divisor,
  }));

  return (
    <div className="space-y-10">
      {familyTrend.length > 0 ? (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">
            {t("dashboard.familyTrend")}
          </h3>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={familyTrend} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <defs>
                  <linearGradient id="familySpend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <Area
                  type="monotone"
                  dataKey="spend"
                  name={t("dashboard.chartFamilySpend")}
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fill="url(#familySpend)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {incomeExpenseData.length > 0 ? (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">
            {t("dashboard.incomeExpenseTitle")}
          </h3>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incomeExpenseData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} minTickGap={28} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <Legend />
                <Bar
                  dataKey="expenses"
                  name={t("dashboard.chartExpenses")}
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="income"
                  name={t("dashboard.chartIncome")}
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {trend.months.length > 0 && trend.members.length > 0 ? (
        <section>
          <h3 className="mb-1 text-sm font-semibold text-slate-800">
            {t("dashboard.memberTrend")}
          </h3>
          <p className="mb-3 text-xs text-slate-500">{t("dashboard.legendHint")}</p>
          {renderMemberLegend(trend.members)}
          <div className="h-72 w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={memberTrendData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} minTickGap={28} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                {visibleTrendMembers.map((member) => (
                  <Line
                    key={member.membershipId}
                    type="monotone"
                    dataKey={member.membershipId}
                    name={member.displayName}
                    stroke={colorFor(member.membershipId)}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {trend.months.length > 0 && trend.members.length > 0 ? (
        <section>
          <h3 className="mb-1 text-sm font-semibold text-slate-800">
            {t("dashboard.balanceEvolution")}
          </h3>
          <p className="mb-3 text-xs text-slate-500">{t("dashboard.legendHint")}</p>
          {renderMemberLegend(trend.members)}
          <div className="h-72 w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={balanceTrendData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} minTickGap={28} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                {visibleTrendMembers.map((member) => (
                  <Line
                    key={member.membershipId}
                    type="monotone"
                    dataKey={member.membershipId}
                    name={member.displayName}
                    stroke={colorFor(member.membershipId)}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {breakeven.months.length > 0 ? (
        <section>
          <h3 className="mb-1 text-sm font-semibold text-slate-800">
            {t("dashboard.breakevenTitle")}
          </h3>
          <p className="mb-3 text-xs text-slate-500">{t("dashboard.breakevenHint")}</p>
          {renderMemberLegend(breakeven.members)}
          <div className="mb-4 flex flex-wrap gap-2">
            {breakeven.items
              .filter((item) => item.currentNetMinor !== 0)
              .map((item) => (
                <div
                  key={item.membershipId}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-800">{item.displayName}</span>{" "}
                  <span className="text-slate-600">
                    {item.breakevenMonth ? (
                      item.monthsToBreakeven === 0 ? (
                        t("dashboard.breakevenNow")
                      ) : (
                        t("dashboard.breakevenIn", {
                          month: monthLabel(item.breakevenMonth),
                          months: item.monthsToBreakeven ?? 0,
                        })
                      )
                    ) : (
                      t("dashboard.breakevenNotReached", { months: breakeven.horizonMonths })
                    )}
                  </span>
                </div>
              ))}
          </div>
          <div className="h-72 w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={breakevenData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  minTickGap={36}
                  tickFormatter={monthLabel}
                />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={tooltipFormatter}
                  labelFormatter={(label) => monthLabel(String(label ?? ""))}
                />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <ReferenceLine
                  x={breakeven.todayMonth}
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  label={{
                    value: t("dashboard.breakevenToday"),
                    position: "insideTopRight",
                    fontSize: 11,
                    fill: "#475569",
                  }}
                />
                {breakeven.firstBreakevenMonth ? (
                  <ReferenceLine
                    x={breakeven.firstBreakevenMonth}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{
                      value: t("dashboard.breakevenPoint"),
                      position: "insideTopLeft",
                      fontSize: 11,
                      fill: "#047857",
                    }}
                  />
                ) : null}
                {visibleBreakevenMembers.map((member) => (
                  <Line
                    key={member.membershipId}
                    type="monotone"
                    dataKey={member.membershipId}
                    name={member.displayName}
                    stroke={colorFor(member.membershipId)}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">
            {t("dashboard.expenseDistribution")}
          </h3>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paidOwed} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <Legend />
                <Bar dataKey="paid" name={t("dashboard.chartPaid")} fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="owed" name={t("dashboard.chartShare")} fill="#c7d2fe" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("dashboard.chartNet")}</h3>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={net} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <Bar dataKey="net" name={t("dashboard.chartNet")} radius={[6, 6, 0, 0]}>
                  {net.map((entry) => (
                    <Cell key={entry.name} fill={entry.net >= 0 ? "#10b981" : "#ef4444"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {kindData.length > 0 ? (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("dashboard.byKindTitle")}</h3>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={kindData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={tooltipFormatter} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <Bar dataKey="amount" name={t("dashboard.byKindTitle")} radius={[6, 6, 0, 0]}>
                  {kindData.map((entry) => (
                    <Cell key={entry.name} fill={entry.amount >= 0 ? "#4f46e5" : "#10b981"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-sm">
          <caption className="sr-only">{t("dashboard.balancesCaption")}</caption>
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2">{t("dashboard.member")}</th>
              <th className="py-2 text-right">{t("dashboard.paid")}</th>
              <th className="py-2 text-right">{t("dashboard.share")}</th>
              <th className="py-2 text-right">{t("dashboard.net")}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.membershipId} className="border-b border-slate-100">
                <td className="py-2 font-medium">
                  <span className="flex items-center gap-2">
                    <Avatar name={member.displayName} src={member.avatarUrl} size={24} />
                    <span>{member.displayName}</span>
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">{format(member.paidMinor)}</td>
                <td className="py-2 text-right tabular-nums">{format(member.owedMinor)}</td>
                <td
                  className={`py-2 text-right font-medium tabular-nums ${
                    member.netMinor >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {format(member.netMinor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
