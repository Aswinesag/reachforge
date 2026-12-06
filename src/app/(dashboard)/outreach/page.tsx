import { OutreachActivityLedger } from "@/components/outreach/outreach-activity-ledger";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";

export default function OutreachPage() {
  const catalog = loadCuratedCatalog();

  return (
    <OutreachActivityLedger
      startups={catalog.startups}
      founders={catalog.founders}
    />
  );
}
