import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePageFamily } from "@/server/page-context";
import { logoutAction } from "@/app/actions";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppVersionBadge } from "@/components/layout/AppVersionBadge";
import { TopNav } from "@/components/layout/TopNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, membership } = await requirePageFamily();
  const t = await getTranslations();
  const links = [{ href: "/dashboard", label: t("nav.dashboard") }];
  const groups = [
    {
      key: "expenses",
      label: t("nav.expenses"),
      items: [
        { href: "/expenses", label: t("nav.overview") },
        { href: "/recurring", label: t("nav.recurring") },
        { href: "/mortgage", label: t("nav.mortgage") },
      ],
    },
    {
      key: "income",
      label: t("nav.income"),
      items: [{ href: "/income", label: t("nav.incomeRecurring") }],
    },
  ];
  const tailLinks = [
    { href: "/members", label: t("nav.members") },
    { href: "/settings", label: t("nav.settings") },
  ];
  const initials = user.displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-2.5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-emerald-500 text-white shadow-sm shadow-indigo-600/25">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
            <span className="flex flex-col leading-none">
              <span className="text-base font-semibold tracking-tight text-slate-900">
                {t("common.appName")}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <span className="max-w-36 truncate">{membership.familyName}</span>
                <span className="rounded-full bg-slate-100 px-1.5 py-px text-[9px] uppercase tracking-wide text-slate-500">
                  {membership.role === "admin" ? t("members.admin") : t("members.memberRole")}
                </span>
              </span>
            </span>
          </Link>
          <TopNav links={links} groups={groups} trailingLinks={tailLinks} />
          <div className="ml-auto flex items-center gap-2.5 text-sm text-slate-600">
            <LanguageSwitcher />
            <span className="hidden items-center gap-2 sm:flex">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                {initials || "?"}
              </span>
              <span className="font-medium text-slate-700">{user.displayName}</span>
            </span>
            <form action={logoutAction}>
              <button
                className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                type="submit"
              >
                {t("common.signOut")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-6">
        <AppVersionBadge />
      </footer>
    </div>
  );
}
