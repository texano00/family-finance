import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePageFamily } from "@/server/page-context";
import { logoutAction } from "@/app/actions";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppVersionBadge } from "@/components/layout/AppVersionBadge";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, membership } = await requirePageFamily();
  const t = await getTranslations();
  const links = [
    { href: "/dashboard", label: t("nav.dashboard") },
    { href: "/expenses", label: t("nav.expenses") },
    { href: "/recurring", label: t("nav.recurring") },
    { href: "/mortgage", label: t("nav.mortgage") },
    { href: "/members", label: t("nav.members") },
    { href: "/settings", label: t("nav.settings") },
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3">
          <span className="font-semibold">{membership.familyName}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs uppercase text-slate-600">
            {membership.role === "admin" ? t("members.admin") : t("members.memberRole")}
          </span>
          <nav className="flex flex-wrap gap-3 text-sm text-slate-700">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="hover:underline">
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-slate-600">
            <LanguageSwitcher />
            <span>{user.displayName}</span>
            <form action={logoutAction}>
              <button className="underline" type="submit">
                {t("common.signOut")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-5xl px-4 pb-6">
        <AppVersionBadge />
      </footer>
    </div>
  );
}
