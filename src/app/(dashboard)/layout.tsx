import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabaseConfigured = isSupabaseConfigured();

  return <AppShell supabaseConfigured={supabaseConfigured}>{children}</AppShell>;
}
