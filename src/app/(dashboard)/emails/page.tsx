import { EmailResearchWorkspace } from "@/components/emails/email-research-workspace";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";

export default function EmailsPage() {
  const catalog = loadCuratedCatalog();

  return (
    <EmailResearchWorkspace
      startups={catalog.startups}
      founders={catalog.founders}
      seedEmails={catalog.founderEmails}
      seedEvidence={catalog.evidence}
      seedResearchRecords={catalog.founderEmailResearch}
    />
  );
}
