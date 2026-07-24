import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/auth/logout-button";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-56 shrink-0 flex-col border-r bg-muted/20 sm:flex">
        <div className="px-4 py-5 text-lg font-semibold tracking-tight">
          <Link href="/dashboard">SEO Analyzer</Link>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-2">
          <Link
            href="/dashboard"
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Dashboard
          </Link>
          <Link
            href="/dashboard/queries"
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Queries
          </Link>
          <Link
            href="/dashboard/pages"
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Pages
          </Link>
          <Link
            href="/dashboard/settings/sync-history"
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Sync history
          </Link>
          <Link
            href="/dashboard/settings/integrations"
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Integrations
          </Link>
        </nav>
        <div className="border-t p-2">
          <LogoutButton />
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 sm:hidden">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
            SEO Analyzer
          </Link>
          <LogoutButton />
        </header>
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
