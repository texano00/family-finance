import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { getEniplenitudeConfig } from "@/server/services/eniplenitude";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { formatAppVersion, getAppVersion } from "@/lib/version";
import {
  saveEniplenitudeConfigAction,
  syncEniplenitudeNowAction,
} from "@/app/actions";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    integration?: string;
    synced?: string;
    imported?: string;
    skipped?: string;
  }>;
}) {
  const { user, membership } = await requirePageFamily();
  const t = await getTranslations();
  const params = await searchParams;
  const appVersion = getAppVersion();
  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );
  const config = getEniplenitudeConfig(getDb(), membership.familyId);
  const frequencyLabel = (value: string) =>
    value === "hourly"
      ? t("settings.enipenitudeFrequencyHourly")
      : value === "daily"
        ? t("settings.enipenitudeFrequencyDaily")
        : value === "weekly"
          ? t("settings.enipenitudeFrequencyWeekly")
          : t("settings.enipenitudeFrequencyMonthly");

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {t("settings.kicker")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("settings.title")}</h1>
      </div>
      <ErrorBanner code={params.error} />
      {params.integration === "saved" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.enipenitudeSaved")}
        </p>
      ) : null}
      {params.synced === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.enipenitudeSynced", {
            imported: params.imported ?? "0",
            skipped: params.skipped ?? "0",
          })}
        </p>
      ) : null}

      <Card title={t("settings.family")}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">{t("settings.name")}</dt>
            <dd>{membership.familyName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("settings.currency")}</dt>
            <dd>{membership.currency}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("settings.yourRole")}</dt>
            <dd>{membership.role === "admin" ? t("members.admin") : t("members.memberRole")}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("settings.signedInAs")}</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("settings.version")}</dt>
            <dd title={appVersion.origin === "image" ? appVersion.commit : undefined}>
              {formatAppVersion(appVersion)}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-slate-500">{t("settings.outOfScope")}</p>
      </Card>

      <Card title={t("settings.enipenitudeTitle")}>
        <p className="mb-4 text-sm text-slate-600">{t("settings.enipenitudeText")}</p>
        {config ? (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeLastRun")}: </span>
                <span className="font-medium">{config.lastRunAt ?? t("settings.enipenitudeNever")}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeStatus")}: </span>
                <span className="font-medium">{config.lastStatus ?? "—"}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeFrequency")}: </span>
                <span className="font-medium">{frequencyLabel(config.frequency)}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeImported")}: </span>
                <span className="font-medium">{config.lastImportedCount ?? 0}</span>
              </p>
            </div>
            {config.lastError ? (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {config.lastError}
              </p>
            ) : null}
          </div>
        ) : null}

        <form action={saveEniplenitudeConfigAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeUsername")}>
              <Input
                name="username"
                type="text"
                required
                autoComplete="username"
                defaultValue={config?.username ?? ""}
              />
            </Field>
            <Field
              label={t("settings.enipenitudePassword")}
              hint={config?.hasPassword ? t("settings.enipenitudePasswordKeep") : undefined}
            >
              <Input
                name="password"
                type="password"
                autoComplete="current-password"
                required={!config}
                placeholder={config?.hasPassword ? "••••••••" : undefined}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeFrequency")}>
              <Select name="frequency" defaultValue={config?.frequency ?? "daily"}>
                <option value="hourly">{t("settings.enipenitudeFrequencyHourly")}</option>
                <option value="daily">{t("settings.enipenitudeFrequencyDaily")}</option>
                <option value="weekly">{t("settings.enipenitudeFrequencyWeekly")}</option>
                <option value="monthly">{t("settings.enipenitudeFrequencyMonthly")}</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm">
              <input type="checkbox" name="enabled" defaultChecked={config?.enabled ?? false} />
              <span className="font-medium text-slate-700">{t("settings.enipenitudeEnabled")}</span>
            </label>
          </div>
          <Field label={t("settings.enipenitudePayer")} hint={t("settings.enipenitudePayerHint")}>
            <Select
              name="payerMembershipId"
              required
              defaultValue={config?.payerMembershipId ?? membership.membershipId}
            >
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              {t("settings.enipenitudeParticipants")}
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
                    defaultChecked={config ? config.participants.includes(member.id) : true}
                  />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-slate-500">{t("settings.enipenitudePdfHint")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("settings.enipenitudeSave")}</Button>
          </div>
        </form>

        {config ? (
          <form action={syncEniplenitudeNowAction} className="mt-4 border-t border-slate-100 pt-4">
            <button
              className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
              type="submit"
            >
              {t("settings.enipenitudeForceNow")}
            </button>
          </form>
        ) : null}
      </Card>

      <Card title={t("settings.exportTitle")}>
        <p className="mb-4 text-sm text-slate-600">{t("settings.exportText")}</p>
        <div className="flex flex-wrap gap-3">
          <a
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
            href="/api/export/transactions"
          >
            {t("settings.downloadCsv")}
          </a>
          <a
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
            href="/api/export/database"
          >
            {t("settings.downloadDatabase")}
          </a>
        </div>
      </Card>
    </div>
  );
}
