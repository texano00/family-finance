"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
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

export function BalanceCharts({
  members,
  exponent,
  currency,
}: {
  members: ChartMember[];
  exponent: number;
  currency: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const divisor = 10 ** exponent;
  const format = (minor: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / divisor);

  const paidOwed = members.map((member) => ({
    name: member.displayName,
    paid: member.paidMinor / divisor,
    owed: member.owedMinor / divisor,
  }));
  const net = members.map((member) => ({
    name: member.displayName,
    net: member.netMinor / divisor,
  }));

  return (
    <div className="space-y-8">
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={paidOwed} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip formatter={(value: unknown) => format(Number(value ?? 0) * divisor)} />
            <Legend />
            <Bar dataKey="paid" name={t("dashboard.chartPaid")} fill="#0f172a" />
            <Bar dataKey="owed" name={t("dashboard.chartShare")} fill="#94a3b8" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={net} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip formatter={(value: unknown) => format(Number(value ?? 0) * divisor)} />
            <ReferenceLine y={0} stroke="#334155" />
            <Bar dataKey="net" name={t("dashboard.chartNet")}>
              {net.map((entry) => (
                <Cell key={entry.name} fill={entry.net >= 0 ? "#059669" : "#dc2626"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t("dashboard.balancesCaption")}</caption>
        <thead>
          <tr className="border-b border-slate-200 text-left">
            <th className="py-2">{t("dashboard.member")}</th>
            <th className="py-2">{t("dashboard.paid")}</th>
            <th className="py-2">{t("dashboard.share")}</th>
            <th className="py-2">{t("dashboard.net")}</th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.membershipId} className="border-b border-slate-100">
              <td className="py-2">{member.displayName}</td>
              <td className="py-2">{format(member.paidMinor)}</td>
              <td className="py-2">{format(member.owedMinor)}</td>
              <td className="py-2">{format(member.netMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
