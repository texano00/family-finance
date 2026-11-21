import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { listMortgages } from "@/server/services/mortgages";
import { formatMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cancelMortgageAction, createMortgageAction } from "@/app/actions";

export default async function MortgagePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );
  const mortgages = listMortgages(getDb(), membership.familyId);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("mortgage.title")}</h1>
      <ErrorBanner code={params.error} />

      <Card title={t("mortgage.existing")}>
        {mortgages.length === 0 ? (
          <p className="text-sm text-slate-600">{t("mortgage.empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2">{t("mortgage.description")}</th>
                <th className="py-2">{t("mortgage.plan")}</th>
                <th className="py-2">{t("mortgage.basis")}</th>
                <th className="py-2 text-right">{t("mortgage.principal")}</th>
                <th className="py-2 text-right">{t("mortgage.remaining")}</th>
                <th className="py-2 text-right">{t("mortgage.sharedOutlay")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {mortgages.map((mortgage) => (
                <tr key={mortgage.mortgageId} className="border-b border-slate-100">
                  <td className="py-2">
                    <Link className="underline" href={`/mortgage/${mortgage.mortgageId}`}>
                      {mortgage.description}
                    </Link>
                  </td>
                  <td className="py-2">
                    {mortgage.amortizationPlan === "french"
                      ? t("mortgage.french")
                      : t("mortgage.italian")}
                  </td>
                  <td className="py-2">
                    {mortgage.contributionBasis === "principal_only"
                      ? t("mortgage.principalOnly")
                      : t("mortgage.totalCost")}
                  </td>
                  <td className="py-2 text-right">{money(mortgage.principalMinor)}</td>
                  <td className="py-2 text-right">{money(mortgage.remainingPrincipalMinor)}</td>
                  <td className="py-2 text-right text-xs">
                    {money(mortgage.familySharedMinor)} / {money(mortgage.payerOutlayMinor)}
                  </td>
                  <td className="py-2 text-right">
                    {mortgage.canceledAt ? (
                      <span className="text-xs text-slate-500">{t("mortgage.canceled")}</span>
                    ) : (
                      <form action={cancelMortgageAction}>
                        <input type="hidden" name="mortgageId" value={mortgage.mortgageId} />
                        <button className="text-xs underline" type="submit">
                          {t("mortgage.cancelFuture")}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title={t("mortgage.addTitle")}>
        <form action={createMortgageAction} className="space-y-4">
          <Field label={t("mortgage.description")}>
            <Input name="description" defaultValue="Mortgage" maxLength={200} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t("mortgage.principal")} (${membership.currency})`}>
              <Input name="principal" required inputMode="decimal" placeholder="100000.00" />
            </Field>
            <Field label={t("mortgage.taeg")} hint={t("mortgage.taegHint")}>
              <Input name="taeg" required inputMode="decimal" defaultValue="3.45" />
            </Field>
            <Field label={t("mortgage.term")}>
              <Input name="termMonths" type="number" min={1} max={600} required defaultValue={240} />
            </Field>
            <Field label={t("mortgage.firstInstallment")}>
              <Input type="date" name="firstDueDate" required defaultValue={todayISO()} />
            </Field>
            <Field label={t("mortgage.amortizationPlan")}>
              <Select name="amortizationPlan" defaultValue="french">
                <option value="french">{t("mortgage.french")}</option>
                <option value="italian">{t("mortgage.italian")}</option>
              </Select>
            </Field>
            <Field label={t("mortgage.contributionBasis")} hint={t("mortgage.basisHint")}>
              <Select name="contributionBasis" defaultValue="principal_only">
                <option value="principal_only">{t("mortgage.principalOnly")}</option>
                <option value="total_cost">{t("mortgage.totalCost")}</option>
              </Select>
            </Field>
          </div>
          <Field label={t("mortgage.payer")}>
            <Select name="payerMembershipId" required>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              {t("mortgage.participants")}
            </legend>
            {members.map((member) => (
              <label key={member.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="participants" value={member.id} defaultChecked />
                {member.displayName}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-slate-500">{t("mortgage.example")}</p>
          <Button>{t("mortgage.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
