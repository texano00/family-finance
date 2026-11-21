import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { todayISO } from "@/lib/dates";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { createExpenseAction } from "@/app/actions";

export default async function NewExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const params = await searchParams;
  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );

  return (
    <div className="mx-auto max-w-2xl">
      <Card title={t("expenseForm.title")}>
        <ErrorBanner code={params.error} />
        <form action={createExpenseAction} className="space-y-4">
          <Field label={t("expenseForm.description")}>
            <Input name="description" required maxLength={200} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("expenseForm.amount", { currency: membership.currency })}>
              <Input name="amount" required inputMode="decimal" placeholder="90.00" />
            </Field>
            <Field label={t("expenseForm.date")}>
              <Input type="date" name="expenseDate" required defaultValue={todayISO()} />
            </Field>
          </div>
          <Field label={t("expenseForm.payer")}>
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
              {t("expenseForm.participants")}
            </legend>
            {members.map((member) => (
              <label key={member.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="participants" value={member.id} defaultChecked />
                {member.displayName}
              </label>
            ))}
          </fieldset>

          <Field label={t("expenseForm.split")} hint={t("expenseForm.splitHint")}>
            <Select name="splitMode" defaultValue="equal">
              <option value="equal">{t("expenseForm.equal")}</option>
              <option value="amounts">{t("expenseForm.amounts")}</option>
              <option value="percentages">{t("expenseForm.percentages")}</option>
            </Select>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            {members.map((member) => (
              <Field
                key={member.id}
                label={t("expenseForm.valueLabel", { name: member.displayName })}
                hint={t("expenseForm.valueHint")}
              >
                <Input name={`value_${member.id}`} inputMode="decimal" />
              </Field>
            ))}
          </div>

          <Button>{t("expenseForm.save")}</Button>
        </form>
      </Card>
    </div>
  );
}
