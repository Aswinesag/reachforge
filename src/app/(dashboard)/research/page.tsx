import { FileSearch } from "lucide-react";
import { ModuleEmptyState } from "@/components/layout/module-empty-state";

export default function ResearchPage() {
  return (
    <ModuleEmptyState
      title="Founder Research"
      phaseLabel="Coming in Phase 3+"
      icon={<FileSearch className="size-5" />}
      description="Founder profiles, background overlaps, and timestamped SourceEvidence provenance records are not yet active in Phase 2."
      plannedCapabilities={[
        "Source-backed founder dossiers linked to official company sites, public profiles, and press sources.",
        "Transparent compatibility rationale showing why each founder matches your skills and target stage.",
        "Strict separation between publicly listed contact emails and pattern-inferred candidates.",
      ]}
    />
  );
}
