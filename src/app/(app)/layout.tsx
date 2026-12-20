import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePageFamily } from "@/server/page-context";
import { logoutAction } from "@/app/actions";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppVersionBadge } from "@/components/layout/AppVersionBadge";
import { TopNav } from "@/components/layout/TopNav";
import { Avatar } from "@/components/ui/avatar";
import { gravatarUrl } from "@/lib/avatar";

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
  const avatarUrl = gravatarUrl(user.email, 80);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="relative mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-emerald-500 text-white shadow-sm shadow-indigo-600/25 sm:h-9 sm:w-9">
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
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
                {t("common.appName")}
              </span>
              <span className="mt-1 hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:flex">
                <span className="max-w-24 truncate sm:max-w-36">{membership.familyName}</span>
                <span className="rounded-full bg-slate-100 px-1.5 py-px text-[9px] uppercase tracking-wide text-slate-500">
                  {membership.role === "admin" ? t("members.admin") : t("members.memberRole")}
                </span>
              </span>
            </span>
          </Link>
          <TopNav
            links={links}
            groups={groups}
            trailingLinks={tailLinks}
            user={{ name: user.displayName, avatarUrl }}
          />
          <div className="ml-auto flex shrink-0 items-center gap-1.5 text-sm text-slate-600 sm:gap-2.5">
            <LanguageSwitcher />
            <span className="hidden items-center gap-2 sm:flex">
              <Avatar name={user.displayName} src={avatarUrl} size={32} />
              <span className="hidden font-medium text-slate-700 md:inline">{user.displayName}</span>
            </span>
            <form action={logoutAction}>
              <button
                className="rounded-lg px-1.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 sm:px-2 sm:text-xs"
                type="submit"
              >
                {t("common.signOut")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-6 sm:px-4 sm:py-8">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-3 pb-6 sm:px-4">
        <AppVersionBadge />
      </footer>
    </div>
  );
}
