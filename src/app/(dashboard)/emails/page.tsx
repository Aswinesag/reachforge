import { EmailsPageShell } from "@/components/emails/emails-page-shell";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";

export default function EmailsPage() {
  const catalog = loadCuratedCatalog();

  return (
    <EmailsPageShell
      startups={catalog.startups}
      founders={catalog.founders}
      seedEmails={catalog.founderEmails}
      seedEvidence={catalog.evidence}
      seedResearchRecords={catalog.founderEmailResearch}
    />
  );
}
