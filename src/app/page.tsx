import { LandingPage } from "@/components/landing/landing-page";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";

export default function HomePage() {
  const catalog = loadCuratedCatalog();

  const featuredStartups = catalog.startups.slice(0, 3).map((startup) => {
    const founder =
      catalog.founders.find(
        (f) => f.startupId === startup.id && f.isPrimaryContact
      ) ??
      catalog.founders.find((f) => f.startupId === startup.id) ??
      null;
    const evidence = catalog.evidence.filter(
      (ev) => ev.entityType === "startup" && ev.startupId === startup.id
    );
    return { startup, founder, evidence };
  });

  return (
    <LandingPage
      stats={{
        startupsCount: catalog.startups.length,
        foundersCount: catalog.founders.length,
        emailsCount: catalog.founderEmails.length,
        evidenceCount: catalog.evidence.length,
      }}
      featuredStartups={featuredStartups}
    />
  );
}
