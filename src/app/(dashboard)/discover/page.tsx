import { DiscoveryWorkspace } from "@/components/discovery/discovery-workspace";
import { searchCuratedStartups } from "@/services/discovery/startup-discovery.service";

export default function DiscoverPage() {
  const initialResult = searchCuratedStartups({});

  return <DiscoveryWorkspace initialResult={initialResult} />;
}
