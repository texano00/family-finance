"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";

export interface NavLink {
  href: string;
  label: string;
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavLink[];
}

export function TopNav({
  links,
  groups,
  trailingLinks = [],
  user,
}: {
  links: NavLink[];
  groups: NavGroup[];
  trailingLinks?: NavLink[];
  user?: { name: string; avatarUrl: string };
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(null);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) {
        setOpen(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const linkClass = (active: boolean) =>
    `whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition ${
      active
        ? "bg-slate-900 text-white shadow-sm"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;
  const mobileLinkClass = (active: boolean) =>
    `block rounded-xl px-3 py-2 text-sm font-medium transition ${
      active
        ? "bg-slate-900 text-white shadow-sm"
        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <div ref={container} className="flex items-center lg:flex-1">
      <nav className="hidden min-w-0 flex-1 items-center gap-1 px-1 py-1 lg:flex">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className={linkClass(isActive(link.href))}>
            {link.label}
          </Link>
        ))}
        {groups.map((group) => {
          const active = group.items.some((item) => isActive(item.href));
          const expanded = open === group.key;
          return (
            <div key={group.key} className="relative">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : group.key)}
                className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {group.label}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  aria-hidden="true"
                  className={`transition ${expanded ? "rotate-180" : ""}`}
                >
                  <path
                    d="M2.5 4.5 6 8l3.5-3.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {expanded ? (
                <div className="absolute left-0 top-full z-30 mt-2 min-w-48 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xl shadow-slate-900/10">
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(null)}
                      className={`block rounded-xl px-3 py-2 text-sm font-medium transition ${
                        isActive(item.href)
                          ? "bg-indigo-50 text-indigo-700"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        {trailingLinks.map((link) => (
          <Link key={link.href} href={link.href} className={linkClass(isActive(link.href))}>
            {link.label}
          </Link>
        ))}
      </nav>

      <button
        type="button"
        aria-label={t("nav.menu")}
        aria-expanded={mobileOpen}
        aria-controls="mobile-nav"
        onClick={() => setMobileOpen((value) => !value)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 lg:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          {mobileOpen ? (
            <path
              d="M5 5l10 10M15 5 5 15"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M4 6h12M4 10h12M4 14h12"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
        </svg>
      </button>

      {mobileOpen ? (
        <div
          id="mobile-nav"
          className="absolute inset-x-0 top-full z-30 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-slate-200 bg-white px-4 py-4 shadow-xl shadow-slate-900/10 lg:hidden"
        >
          {user ? (
            <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
              <Avatar name={user.name} src={user.avatarUrl} size={32} />
              <span className="min-w-0 truncate text-sm font-medium text-slate-800">
                {user.name}
              </span>
            </div>
          ) : null}
          <nav className="space-y-4">
            <div className="space-y-1">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={mobileLinkClass(isActive(link.href))}
                >
                  {link.label}
                </Link>
              ))}
            </div>
            {groups.map((group) => (
              <div key={group.key}>
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {group.label}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={mobileLinkClass(isActive(item.href))}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            {trailingLinks.length > 0 ? (
              <div className="space-y-1 border-t border-slate-100 pt-3">
                {trailingLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={mobileLinkClass(isActive(link.href))}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
