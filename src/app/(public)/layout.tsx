import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppVersionBadge } from "@/components/layout/AppVersionBadge";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-2 flex justify-end">
        <LanguageSwitcher />
      </div>
      <h1 className="mb-6 text-center text-2xl font-semibold">Personal Finance</h1>
      {children}
      <div className="mt-8">
        <AppVersionBadge />
      </div>
    </main>
  );
}
