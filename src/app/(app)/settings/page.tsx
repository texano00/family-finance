import { getTranslations } from "next-intl/server";
import { requirePageFamily } from "@/server/page-context";
import { Card } from "@/components/ui/card";
import { formatAppVersion, getAppVersion } from "@/lib/version";

export default async function SettingsPage() {
  const { user, membership } = await requirePageFamily();
  const t = await getTranslations();
  const appVersion = getAppVersion();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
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

      <Card title={t("settings.exportTitle")}>
        <p className="mb-4 text-sm text-slate-600">{t("settings.exportText")}</p>
        <div className="flex flex-wrap gap-3">
          <a
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100"
            href="/api/export/transactions"
          >
            {t("settings.downloadCsv")}
          </a>
          <a
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100"
            href="/api/export/database"
          >
            {t("settings.downloadDatabase")}
          </a>
        </div>
      </Card>
    </div>
  );
}
