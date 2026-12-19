import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { getMortgageForEdit } from "@/server/services/mortgages";
import { minorToDecimalString } from "@/lib/money";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { updateMortgageAction } from "@/app/actions";

export default async function EditMortgagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const { id } = await params;
  const query = await searchParams;

  let mortgage: ReturnType<typeof getMortgageForEdit>;
  try {
    mortgage = getMortgageForEdit(getDb(), membership.familyId, id);
  } catch {
    notFound();
  }

  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );
  const participants = new Set(mortgage.participants);
  const principalValue = minorToDecimalString(mortgage.principalMinor, membership.currency);
  const interestSharePercent = String(mortgage.interestShareBp / 100);
  const taegValue = (mortgage.taegBp / 100).toFixed(2);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {t("mortgage.editTitle")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{mortgage.description}</h1>
        </div>
        <Link className="text-sm font-medium text-slate-600 hover:text-slate-900" href={`/mortgage/${id}`}>
          {t("mortgageDetail.back")}
        </Link>
      </div>

      <Card title={t("mortgageEdit.detailsTitle")}>
        <ErrorBanner code={query.error} />
        <form action={updateMortgageAction} className="space-y-5">
          <input type="hidden" name="mortgageId" value={id} />
          <Field label={t("mortgage.description")}>
            <Input name="description" defaultValue={mortgage.description} required maxLength={200} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t("mortgage.principal")} (${membership.currency})`}>
              <Input
                name="principal"
                required
                inputMode="decimal"
                defaultValue={principalValue}
              />
            </Field>
            <Field label={t("mortgage.taeg")} hint={t("mortgage.taegHint")}>
              <Input name="taeg" required inputMode="decimal" defaultValue={taegValue} />
            </Field>
            <Field label={t("mortgage.term")}>
              <Input
                name="termMonths"
                type="number"
                min={1}
                max={600}
                required
                defaultValue={mortgage.termMonths}
              />
            </Field>
            <Field label={t("mortgage.firstInstallment")}>
              <Input type="date" name="firstDueDate" required defaultValue={mortgage.firstDueDate} />
            </Field>
            <Field label={t("mortgage.amortizationPlan")}>
              <Select name="amortizationPlan" defaultValue={mortgage.amortizationPlan}>
                <option value="french">{t("mortgage.french")}</option>
                <option value="italian">{t("mortgage.italian")}</option>
              </Select>
            </Field>
            <Field label={t("mortgage.interestShare")} hint={t("mortgage.interestShareHint")}>
              <Input
                name="interestSharePercent"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                defaultValue={interestSharePercent}
              />
            </Field>
          </div>

          <Field label={t("mortgage.payer")}>
            <Select name="payerMembershipId" required defaultValue={mortgage.payerMembershipId}>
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
            <div className="grid gap-2 sm:grid-cols-2">
              {members.map((member) => (
                <label
                  key={member.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="participants"
                    value={member.id}
                    defaultChecked={
                      participants.size === 0 ? true : participants.has(member.id)
                    }
                  />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>

          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {t("mortgage.editHint")}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("mortgageEdit.save")}</Button>
            <Button href={`/mortgage/${id}`} variant="secondary">
              {t("mortgageEdit.cancel")}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
