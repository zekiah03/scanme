import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-side auth guard. Defence in depth alongside the middleware — the
  // dashboard is never rendered for an unauthenticated request.
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between p-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold">
            <span>🛡️</span> SafeRelay QR
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/dashboard" className="text-slate-600 hover:text-brand">
              Dependents
            </Link>
            <Link href="/dashboard/events" className="text-slate-600 hover:text-brand">
              Alerts
            </Link>
            <Link href="/dashboard/settings" className="text-slate-600 hover:text-brand">
              Settings
            </Link>
            <form action={signOut}>
              <button className="text-slate-500 hover:text-danger">Sign out</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
