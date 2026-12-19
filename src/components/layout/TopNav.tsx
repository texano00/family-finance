"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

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
}: {
  links: NavLink[];
  groups: NavGroup[];
  trailingLinks?: NavLink[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const container = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setOpen(null);
  }, [pathname]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(null);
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

  return (
    <nav ref={container} className="flex min-w-0 flex-1 items-center gap-1 px-1 py-1">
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
  );
}
