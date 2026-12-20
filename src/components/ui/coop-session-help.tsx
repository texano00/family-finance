"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";

const COOP_DOMAIN = "www.coopalleanza3-0.it";
const COOP_RECEIPTS_URL =
  "https://www.coopalleanza3-0.it/authentication/dashboard/scontrini-digitali.html";

export function CoopSessionHelp() {
  const t = useTranslations();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const steps = [
    t("settings.coopSessionHelpStep1", { domain: COOP_DOMAIN }),
    t("settings.coopSessionHelpStep2"),
    t("settings.coopSessionHelpStep3"),
    t("settings.coopSessionHelpStep4", { domain: COOP_DOMAIN }),
    t("settings.coopSessionHelpStep5"),
    t("settings.coopSessionHelpStep6"),
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-indigo-400 text-[10px] font-semibold"
        >
          ?
        </span>
        {t("settings.coopSessionHelpOpen")}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="coop-session-help-title"
        className="fixed inset-0 m-auto w-[min(720px,calc(100vw-2rem))] max-h-[min(90vh,860px)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-left text-slate-900 shadow-2xl backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="flex max-h-[min(90vh,860px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                {t("settings.coopTitle")}
              </p>
              <h2 id="coop-session-help-title" className="mt-1 text-xl font-semibold tracking-tight">
                {t("settings.coopSessionHelpTitle")}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={t("settings.coopSessionHelpClose")}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <div className="overflow-y-auto px-5 py-4 sm:px-6">
          <p className="text-sm leading-relaxed text-slate-600">
            {t("settings.coopSessionHelpIntro")}
          </p>

          <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm">
            <p className="font-medium text-indigo-900">{t("settings.coopSessionHelpPortal")}</p>
            <a
              href={COOP_RECEIPTS_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block break-all text-xs font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
            >
              {COOP_RECEIPTS_URL}
            </a>
          </div>

          <ol className="mt-5 space-y-3">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t("settings.coopSessionHelpFormatTitle")}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {t("settings.coopSessionHelpFormatBody")}
            </p>
            <code className="mt-3 block break-all rounded-lg bg-slate-900 px-3 py-2.5 text-xs leading-relaxed text-slate-100">
              {t("settings.coopSessionHelpExample")}
            </code>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-semibold text-amber-900">
              {t("settings.coopSessionHelpDontTitle")}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-amber-900/90">
              {t("settings.coopSessionHelpDontBody")}
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t("settings.coopSessionHelpAltTitle")}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {t("settings.coopSessionHelpAltBody", { domain: COOP_DOMAIN })}
            </p>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            {t("settings.coopSessionHelpNote")}
          </p>
          </div>

          <div className="flex justify-end border-t border-slate-100 px-5 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              {t("settings.coopSessionHelpClose")}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
