"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Mail, Sparkles } from "lucide-react";
import { EmailResearchWorkspace } from "@/components/emails/email-research-workspace";
import { EmailStudioWorkspace } from "@/components/emails/email-studio-workspace";
import type {
  Founder,
  FounderEmail,
  FounderEmailResearchRecord,
  SourceEvidence,
  Startup,
} from "@/types";

interface EmailsPageShellProps {
  startups: Startup[];
  founders: Founder[];
  seedEmails: FounderEmail[];
  seedEvidence: SourceEvidence[];
  seedResearchRecords: FounderEmailResearchRecord[];
}

function EmailsPageShellInner({
  startups,
  founders,
  seedEmails,
  seedEvidence,
  seedResearchRecords,
}: EmailsPageShellProps) {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "research" ? "research" : "studio";
  const founderParam = searchParams.get("founderId");
  const initialFounderId =
    founderParam && founders.some((f) => f.id === founderParam)
      ? founderParam
      : "20000000-0000-4000-8000-000000000026";

  const [activeTab, setActiveTab] = React.useState<"studio" | "research">(
    initialTab
  );
  const [selectedFounderId, setSelectedFounderId] =
    React.useState<string>(initialFounderId);

  return (
    <div className="flex flex-col gap-5">
      {/* Phase 5 + Phase 6 Mode Switcher */}
      <div
        role="tablist"
        aria-label="Email Studio sections"
        className="inline-flex w-fit rounded-lg border border-border bg-card p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "studio"}
          onClick={() => setActiveTab("studio")}
          className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeTab === "studio"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sparkles className="size-3.5" />
          <span>Email Studio (AI &amp; Manual Drafts)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "research"}
          onClick={() => setActiveTab("research")}
          className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeTab === "research"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Mail className="size-3.5" />
          <span>Email Research &amp; DNS Verification</span>
        </button>
      </div>

      {activeTab === "studio" ? (
        <EmailStudioWorkspace
          startups={startups}
          founders={founders}
          seedEmails={seedEmails}
          seedEvidence={seedEvidence}
          seedResearchRecords={seedResearchRecords}
          selectedFounderId={selectedFounderId}
          onSelectFounderId={setSelectedFounderId}
          onSwitchToResearch={(founderId) => {
            setSelectedFounderId(founderId);
            setActiveTab("research");
          }}
        />
      ) : (
        <EmailResearchWorkspace
          startups={startups}
          founders={founders}
          seedEmails={seedEmails}
          seedEvidence={seedEvidence}
          seedResearchRecords={seedResearchRecords}
          initialSelectedFounderId={selectedFounderId}
          onOpenInStudio={(founderId) => {
            setSelectedFounderId(founderId);
            setActiveTab("studio");
          }}
        />
      )}
    </div>
  );
}

export function EmailsPageShell(props: EmailsPageShellProps) {
  return (
    <React.Suspense
      fallback={
        <div className="rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
          Loading Email Studio...
        </div>
      }
    >
      <EmailsPageShellInner {...props} />
    </React.Suspense>
  );
}
