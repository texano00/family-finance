import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { getMortgageSchedule } from "@/server/services/mortgages";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";

export default async function MortgageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const { id } = await params;
  const data = getMortgageSchedule(getDb(), membership.familyId, id);
  const firstRows = data.installments.slice(0, 120);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);
  const plan =
    data.mortgage.amortizationPlan === "french" ? t("mortgage.french") : t("mortgage.italian");
  const basis =
    data.mortgage.contributionBasis === "principal_only"
      ? t("mortgage.principalOnly")
      : t("mortgage.totalCost");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{data.mortgage.description}</h1>
        <Link className="text-sm underline" href="/mortgage">
          {t("mortgageDetail.back")}
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title={t("mortgageDetail.principal")}>
          <p className="text-lg">{money(data.totals.principalMinor)}</p>
        </Card>
        <Card title={t("mortgageDetail.remainingPrincipal")}>
          <p className="text-lg">{money(data.mortgage.remainingPrincipalMinor)}</p>
        </Card>
        <Card title={t("mortgageDetail.familyShared")}>
          <p className="text-lg">{money(data.totals.familySharedMinor)}</p>
        </Card>
        <Card title={t("mortgageDetail.payerOutlay")}>
          <p className="text-lg">{money(data.totals.payerOutlayMinor)}</p>
        </Card>
      </div>

      <Card title={t("mortgageDetail.installments")}>
        <p className="mb-3 text-xs text-slate-500">
          {t("mortgageDetail.meta", {
            count: data.installments.length,
            plan,
            basis,
            rate: (data.mortgage.taegBp / 100).toFixed(2),
          })}
          {data.installments.length > firstRows.length
            ? t("mortgageDetail.showingFirst", { count: firstRows.length })
            : ""}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2">{t("mortgageDetail.index")}</th>
                <th className="py-2">{t("mortgageDetail.due")}</th>
                <th className="py-2 text-right">{t("mortgageDetail.principal")}</th>
                <th className="py-2 text-right">{t("mortgageDetail.interest")}</th>
                <th className="py-2 text-right">{t("mortgageDetail.total")}</th>
                <th className="py-2">{t("mortgageDetail.shares")}</th>
              </tr>
            </thead>
            <tbody>
              {firstRows.map((row) => (
                <tr key={row.index} className="border-b border-slate-100">
                  <td className="py-2">{row.index}</td>
                  <td className="py-2">{row.dueDate}</td>
                  <td className="py-2 text-right">{money(row.principalMinor)}</td>
                  <td className="py-2 text-right">{money(row.interestMinor)}</td>
                  <td className="py-2 text-right">{money(row.totalMinor)}</td>
                  <td className="py-2 text-xs text-slate-600">
                    {row.shares
                      .map((share) => `${share.displayName} ${money(share.shareMinor)}`)
                      .join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
