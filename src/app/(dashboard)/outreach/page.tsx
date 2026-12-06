import { Send } from "lucide-react";
import { ModuleEmptyState } from "@/components/layout/module-empty-state";

export default function OutreachPage() {
  return (
    <ModuleEmptyState
      title="Outreach Tracker"
      phaseLabel="Coming in Later Phase"
      icon={<Send className="size-5" />}
      description="Outreach activity logging, draft status tracking, and follow-up reminders will appear here once Email Studio and draft workflows are active."
      plannedCapabilities={[
        "Audit log of draft edits, clipboard copies, external send markers, and test-only dispatches.",
        "Zero automated bulk emailing—ReachForge never sends unsolicited emails to real founders.",
        "Real activity counts derived exclusively from recorded OutreachEvent entries.",
      ]}
    />
  );
}
