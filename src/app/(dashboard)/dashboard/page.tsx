import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCuratedCatalogSummary } from "@/services/discovery/startup-discovery.service";

export default function DashboardPage() {
  const supabaseConfigured = isSupabaseConfigured();
  const catalogSummary = getCuratedCatalogSummary();

  return (
    <DashboardOverview
      supabaseConfigured={supabaseConfigured}
      catalogSummary={catalogSummary}
    />
  );
}
