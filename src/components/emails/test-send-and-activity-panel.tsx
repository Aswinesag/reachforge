"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SmtpPublicStatus } from "@/services/outreach/outreach.service";
import { getSupabaseAuthSession } from "@/services/auth/supabase-auth.service";
import type {
  Founder,
  OutreachDraft,
  OutreachEvent,
  OutreachEventStatus,
  OutreachEventType,
  Startup,
} from "@/types";

interface TestSendAndActivityPanelProps {
  activeDraft: OutreachDraft | null;
  hasUnsavedChanges: boolean;
  founder: Founder;
  startup: Startup | null;
  events: OutreachEvent[];
  smtpStatus: SmtpPublicStatus | null;
  smtpStatusLoading: boolean;
  onRefreshSmtpStatus: () => void;
  onDispatchCompleted: (
    recordedEvents: OutreachEvent[],
    accepted: boolean
  ) => Promise<void>;
}

function getEventTypeLabel(type: OutreachEventType): string {
  switch (type) {
    case "draft_created":
      return "Draft created";
    case "draft_updated":
      return "Draft updated";
    case "draft_edited":
      return "Draft edited";
    case "test_send_requested":
      return "Test send requested";
    case "test_send_accepted":
      return "SMTP accepted test message";
    case "test_send_failed":
      return "Test send failed";
    case "test_email_sent":
      return "Test email dispatched";
    case "copied_to_clipboard":
      return "Copied to clipboard";
    case "marked_sent_externally":
      return "Marked sent externally";
    case "reply_logged":
      return "Reply logged";
    case "follow_up_scheduled":
      return "Follow-up scheduled";
    case "archived":
      return "Draft archived";
  }
}

function getEventStatusVariant(
  status: OutreachEventStatus
): "verified" | "inferred" | "neutral" | "outline" {
  switch (status) {
    case "accepted":
      return "verified";
    case "failed":
      return "inferred";
    case "pending":
      return "neutral";
    case "recorded":
      return "outline";
  }
}

export function TestSendAndActivityPanel({
  activeDraft,
  hasUnsavedChanges,
  founder,
  startup,
  events,
  smtpStatus,
  smtpStatusLoading,
  onRefreshSmtpStatus,
  onDispatchCompleted,
}: TestSendAndActivityPanelProps) {
  const [confirming, setConfirming] = React.useState(false);
  const [dispatching, setDispatching] = React.useState(false);
  const [dispatchFeedback, setDispatchFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
    smtpMessageId?: string | null;
    warning?: string | null;
  } | null>(null);

  const canInitiateTestSend =
    Boolean(activeDraft) &&
    !hasUnsavedChanges &&
    Boolean(smtpStatus?.configured) &&
    !dispatching;

  const handleConfirmTestSend = async () => {
    if (!activeDraft || !smtpStatus?.testRecipientEmail) return;
    setDispatching(true);
    setDispatchFeedback(null);

    try {
      const authSnapshot = await getSupabaseAuthSession();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (authSnapshot.accessToken) {
        headers.Authorization = `Bearer ${authSnapshot.accessToken}`;
      }

      const response = await fetch("/api/outreach/test-send", {
        method: "POST",
        headers,
        body: JSON.stringify({
          draftId: activeDraft.id,
          founderId: activeDraft.founderId,
          confirmed: true,
          requestedRecipient: smtpStatus.testRecipientEmail,
          draftSnapshot: {
            id: activeDraft.id,
            candidateId: activeDraft.candidateId,
            founderId: activeDraft.founderId,
            subject: activeDraft.subject,
            body: activeDraft.body,
            status: activeDraft.status,
          },
        }),
      });

      const payload = (await response.json()) as {
        accepted?: boolean;
        message?: string;
        error?: string;
        smtpMessageId?: string | null;
        events?: OutreachEvent[];
        persistenceWarning?: string | null;
      };

      if (Array.isArray(payload.events) && payload.events.length > 0) {
        await onDispatchCompleted(
          payload.events,
          Boolean(response.ok && payload.accepted)
        );
      }

      if (!response.ok || !payload.accepted) {
        setDispatchFeedback({
          type: "error",
          message:
            payload.error ??
            "Test dispatch failed. Check server SMTP configuration and try again.",
          warning: payload.persistenceWarning ?? null,
        });
        setConfirming(false);
        return;
      }

      setDispatchFeedback({
        type: "success",
        message:
          payload.message ??
          "SMTP server accepted the test message (does not confirm inbox delivery).",
        smtpMessageId: payload.smtpMessageId ?? null,
        warning: payload.persistenceWarning ?? null,
      });
      setConfirming(false);
    } catch {
      setDispatchFeedback({
        type: "error",
        message:
          "Network error reaching /api/outreach/test-send. No message was sent.",
      });
      setConfirming(false);
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Controlled Test Dispatch Card */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-2 pb-3 sm:flex-row sm:items-start">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-status-verified-fg" />
              <span>Controlled Test Sending (Self-Dispatch Only)</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Send a test copy strictly to your configured{" "}
              <span className="font-mono text-foreground">
                REACHFORGE_TEST_RECIPIENT_EMAIL
              </span>
              . ReachForge never dispatches to researched founder addresses.
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onRefreshSmtpStatus}
            disabled={smtpStatusLoading || dispatching}
          >
            <RefreshCw
              className={`size-3 ${smtpStatusLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh SMTP Status</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* SMTP & Test Recipient Configuration Readout */}
          <div className="rounded-md border border-border bg-surface-subtle/50 p-3 text-xs">
            {smtpStatusLoading && !smtpStatus ? (
              <p className="text-muted-foreground">
                Checking server SMTP and test-recipient configuration...
              </p>
            ) : smtpStatus?.configured && smtpStatus.testRecipientEmail ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="verified">Test Dispatch Ready</Badge>
                  <span className="font-medium text-foreground">
                    Configured Test Recipient:
                  </span>
                  <span className="rounded bg-card px-2 py-0.5 font-mono text-foreground">
                    {smtpStatus.testRecipientEmail}
                  </span>
                </div>
                {smtpStatus.isLocalSmtp ? (
                  <p className="text-muted-foreground">
                    Test sends are locked server-side to this candidate-owned
                    address via local SMTP. Inspect captured messages in Mailpit:{" "}
                    <a
                      href={smtpStatus.mailpitWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 break-all font-mono text-foreground underline underline-offset-4"
                    >
                      <span>{smtpStatus.mailpitWebUrl}</span>
                      <ExternalLink className="size-3 shrink-0" />
                    </a>
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    Test sends are locked server-side to this candidate-owned
                    address via configured server SMTP transport.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="inferred">SMTP / Test Recipient Needed</Badge>
                  <span className="font-medium text-foreground">
                    Test dispatch disabled until server configuration is set
                  </span>
                </div>
                {smtpStatus?.recipientError && (
                  <p className="text-destructive">
                    • {smtpStatus.recipientError}
                  </p>
                )}
                {smtpStatus?.smtpError && (
                  <p className="text-destructive">• {smtpStatus.smtpError}</p>
                )}
                <div className="rounded border border-border bg-card p-2.5 font-mono text-[11px] break-words text-muted-foreground">
                  Draft saving and activity history stay active without SMTP.
                  Local development: run Mailpit (`localhost:1025` SMTP,{" "}
                  <span className="text-foreground">http://localhost:8025</span>{" "}
                  inbox) with `REACHFORGE_TEST_RECIPIENT_EMAIL`,
                  `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, and `SMTP_FROM_EMAIL`.
                  Production deployments must use a real SMTP relay (never
                  Mailpit).
                </div>
              </div>
            )}
          </div>

          {/* Guards for unsaved/missing draft */}
          {!activeDraft ? (
            <p className="text-xs text-muted-foreground">
              Save your email draft above first to unlock controlled test sending
              and view its activity timeline.
            </p>
          ) : hasUnsavedChanges ? (
            <div className="flex items-start gap-2 rounded-md border border-status-inferred-border bg-status-inferred-bg/40 p-3 text-xs text-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-inferred-fg" />
              <span>
                You have unsaved edits in the composer. Save your draft before
                sending a test copy so the dispatched message matches saved
                records.
              </span>
            </div>
          ) : null}

          {/* Result Banner */}
          {dispatchFeedback && (
            <div
              role={dispatchFeedback.type === "error" ? "alert" : "status"}
              className={`space-y-1.5 rounded-md border p-3 text-xs ${
                dispatchFeedback.type === "error"
                  ? "border-destructive/30 bg-destructive/5 text-destructive"
                  : "border-status-verified-border bg-status-verified-bg text-status-verified-fg"
              }`}
            >
              <div className="flex items-start gap-2">
                {dispatchFeedback.type === "error" ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <MailCheck className="mt-0.5 size-4 shrink-0" />
                )}
                <div className="space-y-1">
                  <p className="font-medium">{dispatchFeedback.message}</p>
                  {dispatchFeedback.smtpMessageId && (
                    <p className="font-mono text-[11px]">
                      SMTP Message ID: {dispatchFeedback.smtpMessageId}
                    </p>
                  )}
                  {dispatchFeedback.type === "success" &&
                    smtpStatus?.isLocalSmtp && (
                    <p>
                      Inspect the captured email in{" "}
                      <a
                        href={smtpStatus.mailpitWebUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 break-all font-mono underline underline-offset-4"
                      >
                        <span>Mailpit ({smtpStatus.mailpitWebUrl})</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    </p>
                  )}
                  {dispatchFeedback.warning && (
                    <p className="text-status-inferred-fg">
                      Note: {dispatchFeedback.warning}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Action / Confirmation Step */}
          {!confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!canInitiateTestSend}
                onClick={() => {
                  setDispatchFeedback(null);
                  setConfirming(true);
                }}
              >
                <Send className="size-3.5" />
                <span>Send test email to me</span>
              </Button>
              <span className="text-[11px] text-muted-foreground">
                Target founder ({founder.fullName}
                {startup ? ` · ${startup.name}` : ""}) is never emailed.
              </span>
            </div>
          ) : (
            <div
              role="region"
              aria-label="Confirm test send"
              className="space-y-3 rounded-md border border-primary/40 bg-surface-subtle/60 p-3.5 text-xs"
            >
              <p className="font-semibold text-foreground">
                Confirm controlled test dispatch
              </p>
              <div className="space-y-1 text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">
                    Configured destination:
                  </span>{" "}
                  <span className="font-mono text-foreground">
                    {smtpStatus?.testRecipientEmail}
                  </span>
                </p>
                <p>
                  <span className="font-medium text-foreground">Subject:</span>{" "}
                  [ReachForge Test] {activeDraft?.subject}
                </p>
                <p>
                  This sends strictly to your own configured test email address
                  via SMTP. Acceptance by the SMTP server does not guarantee
                  final inbox delivery.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={dispatching}
                  onClick={() => void handleConfirmTestSend()}
                >
                  {dispatching ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-3.5" />
                  )}
                  <span>
                    {dispatching
                      ? "Dispatching via SMTP..."
                      : "Confirm & Send Test Copy"}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={dispatching}
                  onClick={() => setConfirming(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Draft Activity Timeline Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-muted-foreground" />
            <span>Draft Activity Timeline</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Audit history for the active saved draft (creation, updates, and
            controlled test dispatches). Email bodies and credentials are never
            stored in activity logs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!activeDraft ? (
            <p className="rounded border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              Select or save a draft above to inspect its activity history.
            </p>
          ) : events.length === 0 ? (
            <p className="rounded border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No earlier activity recorded for this draft. New updates and
              test-send attempts will appear here automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="space-y-1 rounded-md border border-border px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {getEventTypeLabel(ev.eventType)}
                      </span>
                      <Badge variant={getEventStatusVariant(ev.status)}>
                        {ev.status}
                      </Badge>
                      {ev.provider && (
                        <Badge variant="outline">{ev.provider}</Badge>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                      <Clock className="size-3" />
                      {new Date(ev.occurredAt).toLocaleString()}
                    </span>
                  </div>

                  {ev.isTestSend && ev.recipientEmail && (
                    <p className="text-muted-foreground">
                      Test recipient:{" "}
                      <span className="font-mono text-foreground">
                        {ev.recipientEmail}
                      </span>
                    </p>
                  )}

                  {ev.smtpMessageId && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      SMTP Message ID: {ev.smtpMessageId}
                    </p>
                  )}

                  {ev.errorMessage && (
                    <p className="text-destructive">
                      {ev.errorCode ? `${ev.errorCode}: ` : ""}
                      {ev.errorMessage}
                    </p>
                  )}

                  {ev.notes && !ev.errorMessage && (
                    <p className="text-muted-foreground">{ev.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
