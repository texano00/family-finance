import Link from "next/link";

export function Button({
  children,
  type = "submit",
  variant = "primary",
  href,
}: {
  children: React.ReactNode;
  type?: "submit" | "button";
  variant?: "primary" | "secondary" | "danger";
  href?: string;
}) {
  const classes = {
    primary:
      "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500",
    secondary:
      "border border-slate-300 bg-white text-slate-900 shadow-sm hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400",
    danger:
      "bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500",
  }[variant];
  const className = `inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-medium transition ${classes}`;
  if (href) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={className}>
      {children}
    </button>
  );
}
