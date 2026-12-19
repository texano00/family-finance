import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppVersionBadge } from "@/components/layout/AppVersionBadge";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations();
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-4 flex justify-end">
        <LanguageSwitcher />
      </div>
      <div className="mb-7 text-center">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-emerald-500 text-white shadow-lg shadow-indigo-600/25">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 17.5 9.2 12l3.4 3 7.4-8.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 6.5H20V11"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {t("common.appName")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{t("common.appTagline")}</p>
      </div>
      {children}
      <div className="mt-8">
        <AppVersionBadge />
      </div>
    </main>
  );
}
