"use client";

import { useLocale, useTranslations } from "next-intl";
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
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
}

export interface ChartTrendMember {
  membershipId: string;
  displayName: string;
  paidMinor: number[];
  shareMinor: number[];
  cumulativeNetMinor: number[];
}

export interface ChartTrend {
  months: string[];
  familySpendMinor: number[];
  members: ChartTrendMember[];
}

export interface ChartKind {
  kind: string;
  amountMinor: number;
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
  byKind,
  exponent,
  currency,
}: {
  members: ChartMember[];
  trend: ChartTrend;
  byKind: ChartKind[];
  exponent: number;
  currency: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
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

  const paidOwed = members.map((member) => ({
    name: member.displayName,
    paid: member.paidMinor / divisor,
    owed: member.owedMinor / divisor,
  }));
  const net = members.map((member) => ({
    name: member.displayName,
    net: member.netMinor / divisor,
  }));
  const familyTrend = trend.months.map((month, index) => ({
    month,
    spend: trend.familySpendMinor[index] / divisor,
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
          <div className="h-72 w-full">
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

      {trend.months.length > 0 && trend.members.length > 0 ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <section>
            <h3 className="mb-3 text-sm font-semibold text-slate-800">
              {t("dashboard.memberTrend")}
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={memberTrendData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={tooltipFormatter} />
                  <Legend />
                  {trend.members.map((member, index) => (
                    <Line
                      key={member.membershipId}
                      type="monotone"
                      dataKey={member.membershipId}
                      name={member.displayName}
                      stroke={PALETTE[index % PALETTE.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section>
            <h3 className="mb-3 text-sm font-semibold text-slate-800">
              {t("dashboard.balanceEvolution")}
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={balanceTrendData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={tooltipFormatter} />
                  <Legend />
                  <ReferenceLine y={0} stroke="#94a3b8" />
                  {trend.members.map((member, index) => (
                    <Line
                      key={member.membershipId}
                      type="monotone"
                      dataKey={member.membershipId}
                      name={member.displayName}
                      stroke={PALETTE[index % PALETTE.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">
            {t("dashboard.expenseDistribution")}
          </h3>
          <div className="h-72 w-full">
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
          <div className="h-72 w-full">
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
          <div className="h-72 w-full">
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

      <table className="w-full border-collapse text-sm">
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
              <td className="py-2 font-medium">{member.displayName}</td>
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
  );
}
