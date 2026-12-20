"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { isLocale, LOCALE_COOKIE, locales, type Language } from "@/i18n/config";

export function LanguageSwitcher() {
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);

  function change(language: Language) {
    startTransition(async () => {
      document.cookie = `${LOCALE_COOKIE}=${language};path=/;max-age=${365 * 86_400};samesite=lax`;
      try {
        const response = await fetch("/api/me/language", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ language }),
        });
        if (!response.ok && response.status !== 401) setError(true);
      } catch {
        setError(true);
      }
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-1 text-xs" aria-live="polite">
      {locales.map((language) => (
        <button
          key={language}
          type="button"
          onClick={() => change(language)}
          disabled={pending && language === current}
          aria-pressed={current === language}
          className={`rounded border px-1.5 py-0.5 uppercase sm:px-2 sm:py-1 ${
            current === language
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-700"
          }`}
        >
          {language}
        </button>
      ))}
      {error ? <span className="text-red-600">!</span> : null}
      {!isLocale(current) ? null : null}
    </div>
  );
}
