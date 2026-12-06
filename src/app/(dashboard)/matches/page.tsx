import { MatchesWorkspace } from "@/components/matches/matches-workspace";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";

export default function MatchesPage() {
  const { startups, founders, evidence } = loadCuratedCatalog();

  return (
    <MatchesWorkspace
      startups={startups}
      founders={founders}
      evidence={evidence}
    />
  );
}
