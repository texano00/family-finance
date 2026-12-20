import { getTranslations } from "next-intl/server";

export function Card({
  title,
  children,
  actions,
}: {
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-18px_rgba(15,23,42,0.18)] backdrop-blur-sm sm:p-6">
      {title ? (
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export async function ErrorBanner({ code }: { code?: string }) {
  if (!code) return null;
  const t = (await getTranslations()) as unknown as {
    (key: string): string;
    has(key: string): boolean;
  };
  const key = `errors.${code}`;
  const message = t.has(key) ? t(key) : code;
  return (
    <p
      role="alert"
      className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
    >
      {message}
    </p>
  );
}
