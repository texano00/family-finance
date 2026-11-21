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
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      {title ? (
        <header className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">{title}</h2>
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
      className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
    >
      {message}
    </p>
  );
}
