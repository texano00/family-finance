import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { getCoopalleanzaConfig } from "@/server/services/coopalleanza";
import { getEniplenitudeConfig } from "@/server/services/eniplenitude";
import { getUnipolmoveConfig } from "@/server/services/unipolmove";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CollapsibleCard } from "@/components/ui/collapsible-card";
import { CoopSessionHelp } from "@/components/ui/coop-session-help";
import { Field, Input, Select } from "@/components/ui/field";
import { formatAppVersion, getAppVersion } from "@/lib/version";
import {
  saveCoopalleanzaConfigAction,
  saveEniplenitudeConfigAction,
  saveUnipolmoveConfigAction,
  syncCoopalleanzaNowAction,
  syncEniplenitudeNowAction,
  syncUnipolmoveNowAction,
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
    coopSaved?: string;
    coopSynced?: string;
    coopImported?: string;
    coopSkipped?: string;
    unipolSaved?: string;
    unipolSynced?: string;
    unipolImported?: string;
    unipolSkipped?: string;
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
  const coopConfig = getCoopalleanzaConfig(getDb(), membership.familyId);
  const unipolConfig = getUnipolmoveConfig(getDb(), membership.familyId);
  const unipolEnvUsername = (process.env.UNIPOLMOVE_USERNAME ?? "").trim();
  const unipolEnvPasswordAvailable = Boolean(process.env.UNIPOLMOVE_PASSWORD);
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
      {params.coopSaved === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.coopSaved")}
        </p>
      ) : null}
      {params.coopSynced === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.coopSynced", {
            imported: params.coopImported ?? "0",
            skipped: params.coopSkipped ?? "0",
          })}
        </p>
      ) : null}
      {params.unipolSaved === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.unipolmoveSaved")}
        </p>
      ) : null}
      {params.unipolSynced === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {t("settings.unipolmoveSynced", {
            imported: params.unipolImported ?? "0",
            skipped: params.unipolSkipped ?? "0",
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

      <CollapsibleCard
        title={t("settings.enipenitudeTitle")}
        defaultOpen={params.integration === "saved" || params.synced === "1"}
      >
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
      </CollapsibleCard>

      <CollapsibleCard
        title={t("settings.coopTitle")}
        defaultOpen={params.coopSaved === "1" || params.coopSynced === "1"}
      >
        <p className="mb-4 text-sm text-slate-600">{t("settings.coopText")}</p>
        {coopConfig ? (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeLastRun")}: </span>
                <span className="font-medium">
                  {coopConfig.lastRunAt ?? t("settings.enipenitudeNever")}
                </span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeStatus")}: </span>
                <span className="font-medium">{coopConfig.lastStatus ?? "—"}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeFrequency")}: </span>
                <span className="font-medium">{frequencyLabel(coopConfig.frequency)}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeImported")}: </span>
                <span className="font-medium">{coopConfig.lastImportedCount ?? 0}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.coopSessionUpdated")}: </span>
                <span className="font-medium">
                  {coopConfig.sessionUpdatedAt ?? t("settings.enipenitudeNever")}
                </span>
              </p>
            </div>
            {coopConfig.lastError ? (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {coopConfig.lastError}
              </p>
            ) : null}
          </div>
        ) : null}

        <form action={saveCoopalleanzaConfigAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeUsername")}>
              <Input
                name="coopUsername"
                type="text"
                required
                autoComplete="username"
                defaultValue={coopConfig?.username ?? ""}
              />
            </Field>
            <Field
              label={t("settings.enipenitudePassword")}
              hint={coopConfig?.hasPassword ? t("settings.enipenitudePasswordKeep") : undefined}
            >
              <Input
                name="password"
                type="password"
                autoComplete="current-password"
                required={!coopConfig}
                placeholder={coopConfig?.hasPassword ? "••••••••" : undefined}
              />
            </Field>
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="coop-session" className="text-sm font-medium text-slate-700">
                {t("settings.coopSession")}
              </label>
              <CoopSessionHelp />
            </div>
            <textarea
              id="coop-session"
              name="session"
              rows={4}
              aria-describedby="coop-session-hint"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 sm:text-xs"
              placeholder={t("settings.coopSessionPlaceholder")}
            />
            <p id="coop-session-hint" className="text-xs leading-relaxed text-slate-500">
              {coopConfig?.hasSession
                ? t("settings.coopSessionKeep")
                : t("settings.coopSessionHint")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeFrequency")}>
              <Select name="coopFrequency" defaultValue={coopConfig?.frequency ?? "daily"}>
                <option value="hourly">{t("settings.enipenitudeFrequencyHourly")}</option>
                <option value="daily">{t("settings.enipenitudeFrequencyDaily")}</option>
                <option value="weekly">{t("settings.enipenitudeFrequencyWeekly")}</option>
                <option value="monthly">{t("settings.enipenitudeFrequencyMonthly")}</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                name="coopEnabled"
                defaultChecked={coopConfig?.enabled ?? false}
              />
              <span className="font-medium text-slate-700">
                {t("settings.enipenitudeEnabled")}
              </span>
            </label>
          </div>
          <Field label={t("settings.enipenitudePayer")} hint={t("settings.enipenitudePayerHint")}>
            <Select
              name="coopPayerMembershipId"
              required
              defaultValue={coopConfig?.payerMembershipId ?? membership.membershipId}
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
                    name="coopParticipants"
                    value={member.id}
                    defaultChecked={
                      coopConfig ? coopConfig.participants.includes(member.id) : true
                    }
                  />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-slate-500">{t("settings.coopPdfHint")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("settings.coopSave")}</Button>
          </div>
        </form>

        {coopConfig ? (
          <form action={syncCoopalleanzaNowAction} className="mt-4 border-t border-slate-100 pt-4">
            <button
              className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
              type="submit"
            >
              {t("settings.coopForceNow")}
            </button>
          </form>
        ) : null}
      </CollapsibleCard>

      <CollapsibleCard
        title={t("settings.unipolmoveTitle")}
        defaultOpen={params.unipolSaved === "1" || params.unipolSynced === "1"}
      >
        <p className="mb-4 text-sm text-slate-600">{t("settings.unipolmoveText")}</p>
        {unipolConfig ? (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeLastRun")}: </span>
                <span className="font-medium">
                  {unipolConfig.lastRunAt ?? t("settings.enipenitudeNever")}
                </span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeStatus")}: </span>
                <span className="font-medium">{unipolConfig.lastStatus ?? "—"}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeFrequency")}: </span>
                <span className="font-medium">{frequencyLabel(unipolConfig.frequency)}</span>
              </p>
              <p>
                <span className="text-slate-500">{t("settings.enipenitudeImported")}: </span>
                <span className="font-medium">{unipolConfig.lastImportedCount ?? 0}</span>
              </p>
            </div>
            {unipolConfig.lastError ? (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {unipolConfig.lastError}
              </p>
            ) : null}
          </div>
        ) : null}

        <form action={saveUnipolmoveConfigAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeUsername")}>
              <Input
                name="unipolUsername"
                type="text"
                required={!unipolConfig && !unipolEnvUsername}
                autoComplete="username"
                defaultValue={unipolConfig?.username ?? unipolEnvUsername}
              />
            </Field>
            <Field
              label={t("settings.enipenitudePassword")}
              hint={
                unipolConfig?.hasPassword
                  ? t("settings.enipenitudePasswordKeep")
                  : unipolEnvPasswordAvailable
                    ? t("settings.unipolmovePasswordEnvHint")
                    : undefined
              }
            >
              <Input
                name="password"
                type="password"
                autoComplete="current-password"
                required={!unipolConfig && !unipolEnvPasswordAvailable}
                placeholder={unipolConfig?.hasPassword ? "••••••••" : undefined}
              />
            </Field>
          </div>
          {unipolEnvUsername || unipolEnvPasswordAvailable ? (
            <p className="text-xs text-slate-500">{t("settings.unipolmoveEnvHint")}</p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.enipenitudeFrequency")}>
              <Select name="unipolFrequency" defaultValue={unipolConfig?.frequency ?? "daily"}>
                <option value="hourly">{t("settings.enipenitudeFrequencyHourly")}</option>
                <option value="daily">{t("settings.enipenitudeFrequencyDaily")}</option>
                <option value="weekly">{t("settings.enipenitudeFrequencyWeekly")}</option>
                <option value="monthly">{t("settings.enipenitudeFrequencyMonthly")}</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                name="unipolEnabled"
                defaultChecked={unipolConfig?.enabled ?? false}
              />
              <span className="font-medium text-slate-700">
                {t("settings.enipenitudeEnabled")}
              </span>
            </label>
          </div>
          <Field label={t("settings.enipenitudePayer")} hint={t("settings.enipenitudePayerHint")}>
            <Select
              name="unipolPayerMembershipId"
              required
              defaultValue={unipolConfig?.payerMembershipId ?? membership.membershipId}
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
                    name="unipolParticipants"
                    value={member.id}
                    defaultChecked={
                      unipolConfig ? unipolConfig.participants.includes(member.id) : true
                    }
                  />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-slate-500">{t("settings.unipolmovePdfHint")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("settings.unipolmoveSave")}</Button>
          </div>
        </form>

        {unipolConfig ? (
          <form action={syncUnipolmoveNowAction} className="mt-4 border-t border-slate-100 pt-4">
            <button
              className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
              type="submit"
            >
              {t("settings.unipolmoveForceNow")}
            </button>
          </form>
        ) : null}
      </CollapsibleCard>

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
