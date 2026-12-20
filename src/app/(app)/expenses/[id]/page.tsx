import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { getExpense } from "@/server/services/expenses";
import { minorToDecimalString } from "@/lib/money";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select } from "@/components/ui/field";
import { deleteExpenseAction, updateExpenseAction } from "@/app/actions";

export default async function EditExpensePage({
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

  let expense: ReturnType<typeof getExpense>;
  try {
    expense = getExpense(getDb(), membership.familyId, id);
  } catch {
    notFound();
  }

  if (expense.kind !== "one_time" || expense.source !== "manual") {
    const destination =
      expense.kind === "mortgage_installment" && expense.mortgageId
        ? `/mortgage/${expense.mortgageId}`
        : expense.kind === "income"
          ? "/income"
          : "/recurring";
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Link className="text-sm font-medium text-slate-600 hover:text-slate-900" href="/expenses">
          ← {t("mortgageDetail.back")}
        </Link>
        <Card title={t("expenseEdit.notEditableTitle")}>
          <p className="mb-4 text-sm text-slate-600">{t("expenseEdit.notEditableBody")}</p>
          <div className="flex flex-wrap gap-3">
            {expense.source === "enipenitude" ||
            expense.source === "coopalleanza" ||
            expense.source === "unipolmove" ? (
              <a
                className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500"
                href={`/api/expenses/${expense.id}/invoice`}
                target="_blank"
                rel="noreferrer"
              >
                {t("expenses.viewPdf")}
              </a>
            ) : (
              <Button href={destination} variant="secondary">
                {t("expenseEdit.openSource")}
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );
  const shareByMember = new Map(expense.shares.map((share) => [share.membershipId, share.shareMinor]));
  const shareValues = members
    .filter((member) => shareByMember.has(member.id))
    .map((member) => shareByMember.get(member.id) ?? 0);
  const isEqual =
    shareValues.length > 0 &&
    Math.max(...shareValues) - Math.min(...shareValues) <= 1 &&
    shareValues.reduce((sum, value) => sum + value, 0) === expense.amountMinor;
  const splitMode = isEqual ? "equal" : "amounts";
  const amountValue = minorToDecimalString(expense.amountMinor, expense.currency);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {t("expenseEdit.kicker")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{expense.description}</h1>
        </div>
        <Link className="text-sm font-medium text-slate-600 hover:text-slate-900" href="/expenses">
          ← {t("mortgageDetail.back")}
        </Link>
      </div>

      <Card title={t("expenseEdit.title")}>
        <ErrorBanner code={query.error} />
        <form action={updateExpenseAction} className="space-y-4">
          <input type="hidden" name="expenseId" value={expense.id} />
          <Field label={t("expenseForm.description")}>
            <Input name="description" required maxLength={200} defaultValue={expense.description} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("expenseForm.amount", { currency: expense.currency })}>
              <Input name="amount" required inputMode="decimal" defaultValue={amountValue} />
            </Field>
            <Field label={t("expenseForm.date")}>
              <Input type="date" name="expenseDate" required defaultValue={expense.expenseDate} />
            </Field>
          </div>
          <Field label={t("expenseForm.payer")}>
            <Select name="payerMembershipId" required defaultValue={expense.payerMembershipId}>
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
                    defaultChecked={shareByMember.has(member.id)}
                  />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>

          <Field label={t("expenseForm.split")} hint={t("expenseForm.splitHint")}>
            <Select name="splitMode" defaultValue={splitMode}>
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
                <Input
                  name={`value_${member.id}`}
                  inputMode="decimal"
                  defaultValue={
                    shareByMember.has(member.id)
                      ? minorToDecimalString(shareByMember.get(member.id) ?? 0, expense.currency)
                      : ""
                  }
                />
              </Field>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("expenseEdit.save")}</Button>
            <Button href="/expenses" variant="secondary">
              {t("expenseEdit.cancel")}
            </Button>
          </div>
        </form>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <form action={deleteExpenseAction}>
            <input type="hidden" name="expenseId" value={expense.id} />
            <ConfirmButton
              message={t("expenses.deleteConfirm")}
              className="text-sm font-medium text-rose-600 hover:text-rose-800"
            >
              {t("expenseEdit.delete")}
            </ConfirmButton>
          </form>
        </div>
      </Card>
    </div>
  );
}
