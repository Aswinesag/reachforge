import { ResearchDirectory } from "@/components/research/research-directory";
import { listResearchedFounders } from "@/services/research/founder-research.service";

export default function ResearchPage() {
  const founders = listResearchedFounders();

  return <ResearchDirectory founders={founders} />;
}
