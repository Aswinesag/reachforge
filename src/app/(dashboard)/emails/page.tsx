import { Mail } from "lucide-react";
import { ModuleEmptyState } from "@/components/layout/module-empty-state";

export default function EmailsPage() {
  return (
    <ModuleEmptyState
      title="Email Studio"
      phaseLabel="Coming in Later Phase"
      icon={<Mail className="size-5" />}
      description="Personalised cold-email drafting and email verification inspection are not implemented in Phase 2. No sample drafts or email addresses are fabricated."
      plannedCapabilities={[
        "Modular personalised draft generation grounded in verified candidate and startup context—no external LLM required.",
        "Clear distinction between publicly listed emails and inferred patterns, with DNS/MX checks that never claim mailbox proof.",
        "Editable drafts with safe test-only sending restricted to your own candidate email address.",
      ]}
    />
  );
}
