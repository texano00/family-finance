export function CollapsibleCard({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group min-w-0 rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-18px_rgba(15,23,42,0.18)] backdrop-blur-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 outline-none transition hover:bg-slate-50/70 focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:px-6 [&::-webkit-details-marker]:hidden">
        <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
        <span
          aria-hidden="true"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs text-slate-500 transition-transform group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <div className="border-t border-slate-100 px-4 pb-4 pt-4 sm:px-6 sm:pb-6">{children}</div>
    </details>
  );
}
