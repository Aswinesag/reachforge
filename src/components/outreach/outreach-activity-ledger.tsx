"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, History, Mail, Send, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getOutreachDraftRepository,
  getOutreachEventRepository,
} from "@/services/outreach/outreach.service";
import type {
  Founder,
  OutreachDraft,
  OutreachEvent,
  Startup,
} from "@/types";

interface OutreachActivityLedgerProps {
  startups: Startup[];
  founders: Founder[];
}

export function OutreachActivityLedger({
  startups,
  founders,
}: OutreachActivityLedgerProps) {
  const [loading, setLoading] = React.useState(true);
  const [drafts, setDrafts] = React.useState<OutreachDraft[]>([]);
  const [events, setEvents] = React.useState<OutreachEvent[]>([]);
  const [mode, setMode] = React.useState<"local_draft" | "supabase">(
    "local_draft"
  );

  React.useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([
        getOutreachDraftRepository().listDrafts(),
        getOutreachEventRepository().listAllEvents(),
      ]).then(([draftsRes, eventsRes]) => {
        if (!active) return;
        setDrafts(draftsRes.drafts);
        setEvents(eventsRes.events);
        setMode(draftsRes.mode);
        setLoading(false);
      });
    };

    load();
    const handleAuthChanged = () => load();
    window.addEventListener("reachforge:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("reachforge:auth-changed", handleAuthChanged);
    };
  }, []);

  const founderById = React.useMemo(
    () => new Map(founders.map((f) => [f.id, f])),
    [founders]
  );
  const startupById = React.useMemo(
    () => new Map(startups.map((s) => [s.id, s])),
    [startups]
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground">
              Outreach Tracker — Saved Drafts &amp; Activity Log
            </h2>
            <Badge variant="neutral">
              {mode === "supabase" ? "Supabase Mode" : "Local Draft Mode"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Read-only audit ledger of your saved drafts and controlled self-test
            dispatches. ReachForge never runs bulk campaigns or sends unsolicited
            emails to founders.
          </p>
        </div>

        <Link
          href="/emails"
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          <Mail className="size-3.5" />
          <span>Open Email Studio</span>
        </Link>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Saved Drafts</p>
            <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
              {loading ? "—" : drafts.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Recorded Activity Events
            </p>
            <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
              {loading ? "—" : events.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Self-Test Sends Accepted
            </p>
            <p className="tabular-metrics mt-1 font-mono text-2xl font-semibold text-foreground">
              {loading
                ? "—"
                : events.filter((e) => e.eventType === "test_send_accepted")
                    .length}
            </p>
          </CardContent>
        </Card>
      </div>

      {!loading && drafts.length === 0 && events.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
              <Send className="size-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              No outreach drafts or activity events yet
            </h3>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted-foreground">
              Draft creation, edits, and controlled test sends performed in Email
              Studio appear here automatically.
            </p>
            <Link
              href="/emails"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "mt-5",
              })}
            >
              <span>Go to Email Studio</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-muted-foreground" />
                <span>Saved Drafts ({drafts.length})</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Open any draft in Email Studio to edit or trigger a candidate
                test send.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {drafts.map((draft) => {
                const founder = founderById.get(draft.founderId);
                const startup = founder
                  ? startupById.get(founder.startupId)
                  : null;
                return (
                  <div
                    key={draft.id}
                    className="flex flex-col justify-between gap-2 rounded-md border border-border p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-semibold text-foreground">
                        {draft.subject}
                      </p>
                      <p className="text-muted-foreground">
                        {founder?.fullName ?? "Founder"}
                        {startup ? ` · ${startup.name}` : ""} ·{" "}
                        <span className="font-mono">{draft.status}</span>
                      </p>
                    </div>
                    <Link
                      href={`/emails?founderId=${draft.founderId}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                        className: "shrink-0",
                      })}
                    >
                      Open in Studio
                    </Link>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-muted-foreground" />
                <span>Recent Activity Events ({events.length})</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Chronological history across drafts (never includes bodies or
                credentials).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {events.map((ev) => {
                const founder = founderById.get(ev.founderId);
                return (
                  <div
                    key={ev.id}
                    className="space-y-1 rounded-md border border-border px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{ev.eventType}</Badge>
                        <Badge
                          variant={
                            ev.status === "accepted"
                              ? "verified"
                              : ev.status === "failed"
                                ? "inferred"
                                : "neutral"
                          }
                        >
                          {ev.status}
                        </Badge>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                        <Clock className="size-3" />
                        {new Date(ev.occurredAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      Founder: {founder?.fullName ?? ev.founderId}
                      {ev.recipientEmail
                        ? ` · Test recipient: ${ev.recipientEmail}`
                        : ""}
                    </p>
                    {ev.errorMessage && (
                      <p className="break-words text-destructive">
                        {ev.errorMessage}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
