import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function DashboardPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return <DashboardOverview supabaseConfigured={supabaseConfigured} />;
}
