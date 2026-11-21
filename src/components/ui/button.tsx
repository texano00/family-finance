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
    primary: "bg-slate-900 text-white hover:bg-slate-700",
    secondary: "border border-slate-300 bg-white text-slate-900 hover:bg-slate-100",
    danger: "bg-red-600 text-white hover:bg-red-500",
  }[variant];
  const className = `inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition ${classes}`;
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
