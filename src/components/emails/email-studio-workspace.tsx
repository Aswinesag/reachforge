"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  Loader2,
  Mail,
  PenLine,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getDiscoveryMethodLabel } from "@/lib/email";
import { getCandidateProfileRepository } from "@/services/candidate/candidate.service";
import {
  getSourceKindLabel,
  getStageLabel,
} from "@/services/discovery/startup-discovery.service";
import {
  getEmailResearchRepository,
  mergeEmailResearchSnapshot,
  type EmailResearchOverlayState,
} from "@/services/email/email-repository";
import {
  evaluateFounderMatch,
  type FounderMatchRecommendation,
} from "@/services/matching/matching.service";
import {
  countWords,
  getOutreachDraftRepository,
  getOutreachEventRepository,
  type GeneratedEmailResult,
  type LlmProviderPublicStatus,
  type SmtpPublicStatus,
} from "@/services/outreach/outreach.service";
import {
  getEffectiveProvider,
  resolveProviderSelectionOnStatusLoad,
} from "@/services/outreach/provider-selection";
import { TestSendAndActivityPanel } from "@/components/emails/test-send-and-activity-panel";
import type {
  CandidateOnboardingProfile,
  DraftEvidenceReference,
  DraftGenerationMode,
  EmailTone,
  Founder,
  FounderEmail,
  FounderEmailResearchRecord,
  LlmProviderId,
  OutreachDraft,
  OutreachDraftStatus,
  OutreachEvent,
  PersonalizationSignal,
  SourceEvidence,
  Startup,
} from "@/types";

interface EmailStudioWorkspaceProps {
  startups: Startup[];
  founders: Founder[];
  seedEmails: FounderEmail[];
  seedEvidence: SourceEvidence[];
  seedResearchRecords: FounderEmailResearchRecord[];
  selectedFounderId: string;
  onSelectFounderId: (founderId: string) => void;
  onSwitchToResearch?: (founderId: string) => void;
}

interface EditorSnapshot {
  draftId: string | null;
  founderId: string;
  founderEmailId: string;
  subject: string;
  body: string;
  tone: EmailTone;
  status: OutreachDraftStatus;
}

type PendingNavigationAction =
  | { kind: "select_founder"; founderId: string }
  | { kind: "load_draft"; draft: OutreachDraft }
  | { kind: "new_manual" }
  | { kind: "regenerate" };

function getModeLabel(mode: DraftGenerationMode): string {
  switch (mode) {
    case "local_model_assisted":
      return "AI Assisted";
    case "manual_edited":
      return "Manual Draft";
    case "deterministic_template":
      return "Structured Draft";
  }
}

function getStatusBadgeVariant(
  status: OutreachDraftStatus
): "verified" | "inferred" | "neutral" {
  switch (status) {
    case "ready":
      return "verified";
    case "test_sent":
      return "inferred";
    default:
      return "neutral";
  }
}

export function EmailStudioWorkspace({
  startups,
  founders,
  seedEmails,
  seedEvidence,
  seedResearchRecords,
  selectedFounderId,
  onSelectFounderId,
  onSwitchToResearch,
}: EmailStudioWorkspaceProps) {
  const [candidateProfile, setCandidateProfile] =
    React.useState<CandidateOnboardingProfile | null>(null);
  const [candidateRowId, setCandidateRowId] =
    React.useState<string>("local-candidate");
  const [profileLoaded, setProfileLoaded] = React.useState(false);

  const [emailOverlay, setEmailOverlay] =
    React.useState<EmailResearchOverlayState>({
      addedEmails: [],
      updatedEmailsById: {},
      addedEvidence: [],
      researchByFounderId: {},
    });

  const [savedDrafts, setSavedDrafts] = React.useState<OutreachDraft[]>([]);
  const [outreachEvents, setOutreachEvents] = React.useState<OutreachEvent[]>([]);
  const [persistenceMode, setPersistenceMode] = React.useState<
    "local_draft" | "supabase"
  >("local_draft");

  // SMTP Test Dispatch Configuration Status
  const [smtpStatus, setSmtpStatus] = React.useState<SmtpPublicStatus | null>(
    null
  );
  const [smtpStatusLoading, setSmtpStatusLoading] = React.useState(true);

  // LLM Provider Configuration Status
  const [defaultProvider, setDefaultProvider] =
    React.useState<LlmProviderId>("ollama");
  const [selectedProvider, setSelectedProvider] =
    React.useState<LlmProviderId | null>(null);
  const [providerStatuses, setProviderStatuses] = React.useState<
    LlmProviderPublicStatus[]
  >([]);
  const [statusLoading, setStatusLoading] = React.useState(true);
  const effectiveProvider = getEffectiveProvider(
    selectedProvider,
    defaultProvider
  );

  // Filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [directoryFilter, setDirectoryFilter] = React.useState<
    "all" | "with_email" | "with_drafts"
  >("all");
  const [draftScopeFilter, setDraftScopeFilter] = React.useState<
    "founder" | "all"
  >("founder");

  // Composer State
  const initialDefaultEmailId = React.useMemo(
    () => seedEmails.find((em) => em.founderId === selectedFounderId)?.id ?? "",
    [seedEmails, selectedFounderId]
  );
  const [activeDraftId, setActiveDraftId] = React.useState<string | null>(null);
  const [selectedFounderEmailId, setSelectedFounderEmailId] =
    React.useState<string>(initialDefaultEmailId);
  const [tone, setTone] = React.useState<EmailTone>("professional");
  const [status, setStatus] = React.useState<OutreachDraftStatus>("draft");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [generationMode, setGenerationMode] =
    React.useState<DraftGenerationMode>("manual_edited");
  const [generationProvider, setGenerationProvider] =
    React.useState<LlmProviderId | null>(null);
  const [modelIdentifier, setModelIdentifier] = React.useState<string | null>(
    null
  );
  const [generatedAt, setGeneratedAt] = React.useState<string | null>(null);
  const [personalizationSignals, setPersonalizationSignals] = React.useState<
    PersonalizationSignal[]
  >([]);
  const [evidenceReferences, setEvidenceReferences] = React.useState<
    DraftEvidenceReference[]
  >([]);
  const [generationWarnings, setGenerationWarnings] = React.useState<string[]>(
    []
  );
  const [wasEditedAfterAi, setWasEditedAfterAi] = React.useState(false);

  const [savedBaseline, setSavedBaseline] = React.useState<EditorSnapshot>({
    draftId: null,
    founderId: selectedFounderId,
    founderEmailId: initialDefaultEmailId,
    subject: "",
    body: "",
    tone: "professional",
    status: "draft",
  });

  const [pendingAction, setPendingAction] =
    React.useState<PendingNavigationAction | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error" | "warning";
    message: string;
    hint?: string | null;
  } | null>(null);

  const fetchProviderStatusData = React.useCallback(async (): Promise<{
    defaultProvider: LlmProviderId;
    providers: LlmProviderPublicStatus[];
  }> => {
    try {
      const response = await fetch("/api/outreach/generate", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return (await response.json()) as {
        defaultProvider: LlmProviderId;
        providers: LlmProviderPublicStatus[];
      };
    } catch {
      return {
        defaultProvider: "ollama",
        providers: [
          {
            provider: "ollama",
            label: "Ollama (Local Open-Weight Inference)",
            configured: false,
            available: false,
            model: null,
            message:
              "Unable to query server LLM status. Manual draft creation remains fully available.",
            setupHint: null,
          },
        ],
      };
    }
  }, []);

  const fetchSmtpStatusData = React.useCallback(async (): Promise<SmtpPublicStatus> => {
    try {
      const response = await fetch("/api/outreach/test-send", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return (await response.json()) as SmtpPublicStatus;
    } catch {
      return {
        configured: false,
        recipientConfigured: false,
        testRecipientEmail: null,
        recipientError: "Unable to query server test-send configuration.",
        smtpConfigured: false,
        smtpError: "Unable to query server SMTP status.",
        isLocalSmtp: false,
        mailpitWebUrl: "http://localhost:8025",
      };
    }
  }, []);

  const loadSmtpStatus = React.useCallback(async () => {
    setSmtpStatusLoading(true);
    const data = await fetchSmtpStatusData();
    setSmtpStatus(data);
    setSmtpStatusLoading(false);
  }, [fetchSmtpStatusData]);

  const loadProviderStatuses = React.useCallback(async () => {
    setStatusLoading(true);
    const data = await fetchProviderStatusData();
    setDefaultProvider(data.defaultProvider);
    setSelectedProvider((prev) =>
      resolveProviderSelectionOnStatusLoad(prev, data.defaultProvider)
    );
    setProviderStatuses(data.providers);
    setStatusLoading(false);
  }, [fetchProviderStatusData]);

  React.useEffect(() => {
    let active = true;

    const loadAllData = () => {
      Promise.all([
        getCandidateProfileRepository().loadProfile(),
        Promise.resolve(getEmailResearchRepository().loadOverlay()),
        getOutreachDraftRepository().listDrafts(),
        getOutreachEventRepository().listAllEvents(),
        fetchProviderStatusData(),
        fetchSmtpStatusData(),
      ]).then(
        ([
          profileResult,
          overlayResult,
          draftsResult,
          eventsResult,
          statusData,
          smtpData,
        ]) => {
          if (!active) return;
          setCandidateProfile(profileResult.profile);
          setCandidateRowId(profileResult.candidateId ?? "local-candidate");
          setProfileLoaded(true);
          setEmailOverlay(overlayResult);
          setSavedDrafts(draftsResult.drafts);
          setOutreachEvents(eventsResult.events);
          setPersistenceMode(draftsResult.mode);
          setDefaultProvider(statusData.defaultProvider);
          setSelectedProvider((prev) =>
            resolveProviderSelectionOnStatusLoad(
              prev,
              statusData.defaultProvider
            )
          );
          setProviderStatuses(statusData.providers);
          setStatusLoading(false);
          setSmtpStatus(smtpData);
          setSmtpStatusLoading(false);
        }
      );
    };

    loadAllData();
    const handleAuthChanged = () => loadAllData();
    window.addEventListener("reachforge:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("reachforge:auth-changed", handleAuthChanged);
    };
  }, [fetchProviderStatusData, fetchSmtpStatusData]);

  const emailSnapshot = React.useMemo(
    () =>
      mergeEmailResearchSnapshot(
        {
          founders,
          emails: seedEmails,
          evidence: seedEvidence,
          researchRecords: seedResearchRecords,
        },
        emailOverlay,
        "local_research"
      ),
    [founders, seedEmails, seedEvidence, seedResearchRecords, emailOverlay]
  );

  const startupById = React.useMemo(
    () => new Map(startups.map((s) => [s.id, s])),
    [startups]
  );

  const matchByFounderId = React.useMemo(() => {
    const map = new Map<string, FounderMatchRecommendation>();
    if (!candidateProfile || candidateProfile.fullName.trim().length < 2) {
      return map;
    }

    for (const founder of founders) {
      const startup = startupById.get(founder.startupId);
      if (!startup) continue;

      const startupEv = emailSnapshot.evidence.filter(
        (ev) => ev.entityType === "startup" && ev.startupId === startup.id
      );
      const founderEv = emailSnapshot.evidence.filter(
        (ev) => ev.entityType === "founder" && ev.founderId === founder.id
      );

      map.set(
        founder.id,
        evaluateFounderMatch({
          candidate: candidateProfile,
          candidateId: "local-candidate",
          startup,
          founder,
          startupEvidence: startupEv,
          founderEvidence: founderEv,
        })
      );
    }

    return map;
  }, [candidateProfile, founders, startupById, emailSnapshot.evidence]);

  const emailsByFounderId = React.useMemo(() => {
    const map = new Map<string, FounderEmail[]>();
    for (const em of emailSnapshot.emails) {
      const list = map.get(em.founderId) ?? [];
      list.push(em);
      map.set(em.founderId, list);
    }
    return map;
  }, [emailSnapshot.emails]);

  const draftsByFounderId = React.useMemo(() => {
    const map = new Map<string, OutreachDraft[]>();
    for (const draft of savedDrafts) {
      const list = map.get(draft.founderId) ?? [];
      list.push(draft);
      map.set(draft.founderId, list);
    }
    return map;
  }, [savedDrafts]);

  const sortedFounders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = founders.filter((founder) => {
      const startup = startupById.get(founder.startupId);
      if (!startup) return false;

      if (directoryFilter === "with_email") {
        if ((emailsByFounderId.get(founder.id) ?? []).length === 0) {
          return false;
        }
      } else if (directoryFilter === "with_drafts") {
        if ((draftsByFounderId.get(founder.id) ?? []).length === 0) {
          return false;
        }
      }

      if (q.length > 0) {
        const haystack = [
          founder.fullName,
          founder.roleTitle,
          startup.name,
          startup.industry,
          startup.hqCity ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const matchA = matchByFounderId.get(a.id)?.overallScore ?? -1;
      const matchB = matchByFounderId.get(b.id)?.overallScore ?? -1;
      if (matchA !== matchB) return matchB - matchA;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [
    founders,
    startupById,
    searchQuery,
    directoryFilter,
    emailsByFounderId,
    draftsByFounderId,
    matchByFounderId,
  ]);

  const selectedFounder = React.useMemo(
    () =>
      founders.find((f) => f.id === selectedFounderId) ??
      sortedFounders[0] ??
      founders[0],
    [founders, sortedFounders, selectedFounderId]
  );

  const selectedStartup = selectedFounder
    ? startupById.get(selectedFounder.startupId) ?? null
    : null;

  const selectedFounderEmails = React.useMemo(
    () =>
      selectedFounder ? emailsByFounderId.get(selectedFounder.id) ?? [] : [],
    [selectedFounder, emailsByFounderId]
  );

  const selectedMatch = selectedFounder
    ? matchByFounderId.get(selectedFounder.id) ?? null
    : null;

  const selectedFounderEvidence = React.useMemo(() => {
    if (!selectedFounder || !selectedStartup) return [];
    return emailSnapshot.evidence.filter(
      (ev) =>
        (ev.entityType === "founder" && ev.founderId === selectedFounder.id) ||
        (ev.entityType === "startup" && ev.startupId === selectedStartup.id)
    );
  }, [selectedFounder, selectedStartup, emailSnapshot.evidence]);

  const hasUnsavedChanges = React.useMemo(() => {
    const trimmedSubject = subject.trim();
    const trimmedBody = body.trim();
    if (
      activeDraftId === null &&
      savedBaseline.subject === "" &&
      savedBaseline.body === ""
    ) {
      return trimmedSubject.length > 0 || trimmedBody.length > 0;
    }

    return (
      subject !== savedBaseline.subject ||
      body !== savedBaseline.body ||
      tone !== savedBaseline.tone ||
      status !== savedBaseline.status ||
      selectedFounderEmailId !== savedBaseline.founderEmailId
    );
  }, [
    activeDraftId,
    subject,
    body,
    tone,
    status,
    selectedFounderEmailId,
    savedBaseline,
  ]);

  // Warn before closing/reloading browser tab if edits are unsaved
  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const activeProviderStatus =
    providerStatuses.find((p) => p.provider === effectiveProvider) ??
    providerStatuses.find((p) => p.provider === defaultProvider) ??
    providerStatuses[0] ??
    null;

  const resetComposerForFounder = React.useCallback(
    (founderId: string) => {
      const emails = emailsByFounderId.get(founderId) ?? [];
      const defaultEmailId = emails[0]?.id ?? "";
      setActiveDraftId(null);
      setSelectedFounderEmailId(defaultEmailId);
      setSubject("");
      setBody("");
      setTone("professional");
      setStatus("draft");
      setGenerationMode("manual_edited");
      setGenerationProvider(null);
      setModelIdentifier(null);
      setGeneratedAt(null);
      setPersonalizationSignals([]);
      setEvidenceReferences([]);
      setGenerationWarnings([]);
      setWasEditedAfterAi(false);
      setSavedBaseline({
        draftId: null,
        founderId,
        founderEmailId: defaultEmailId,
        subject: "",
        body: "",
        tone: "professional",
        status: "draft",
      });
    },
    [emailsByFounderId]
  );

  const applyDraftIntoEditor = React.useCallback(
    (draft: OutreachDraft) => {
      if (draft.founderId !== selectedFounderId) {
        onSelectFounderId(draft.founderId);
      }
      const nextEmailId = draft.founderEmailId ?? "";
      const nextTone = draft.tone ?? "professional";
      setActiveDraftId(draft.id);
      setSelectedFounderEmailId(nextEmailId);
      setSubject(draft.subject);
      setBody(draft.body);
      setTone(nextTone);
      setStatus(draft.status);
      setGenerationMode(draft.generationMode);
      setGenerationProvider(draft.generationProvider ?? null);
      setModelIdentifier(draft.modelIdentifier ?? null);
      setGeneratedAt(draft.generatedAt ?? null);
      setPersonalizationSignals(draft.personalizationSignals);
      setEvidenceReferences(draft.evidenceReferences ?? []);
      setGenerationWarnings([]);
      setWasEditedAfterAi(draft.generationMode === "manual_edited");
      setSavedBaseline({
        draftId: draft.id,
        founderId: draft.founderId,
        founderEmailId: nextEmailId,
        subject: draft.subject,
        body: draft.body,
        tone: nextTone,
        status: draft.status,
      });
      setPendingAction(null);
      setFeedback({
        type: "success",
        message: "Loaded saved draft into editor.",
      });
    },
    [onSelectFounderId, selectedFounderId]
  );

  const runGenerateRequest = React.useCallback(async () => {
    if (!selectedFounder) return;
    if (!candidateProfile || candidateProfile.fullName.trim().length < 2) {
      setFeedback({
        type: "error",
        message:
          "Please save your candidate profile (at least full name and email) under My Profile before generating AI drafts, or author a manual draft below.",
      });
      return;
    }

    setGenerating(true);
    setPendingAction(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/outreach/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          founderId: selectedFounder.id,
          founderEmailId: selectedFounderEmailId || null,
          tone,
          provider: effectiveProvider,
          candidateProfile,
          candidateId: candidateRowId,
          match: selectedMatch ?? undefined,
        }),
      });

      const payload = (await response.json()) as
        | {
            draft: GeneratedEmailResult;
            match: FounderMatchRecommendation;
            personalizationScope: string;
          }
        | {
            code?: string;
            error: string;
            setupHint?: string | null;
          };

      if (!response.ok || "error" in payload) {
        setFeedback({
          type: "error",
          message:
            "error" in payload
              ? payload.error
              : "Email generation failed. Check local LLM configuration or compose manually.",
          hint: "setupHint" in payload ? payload.setupHint : null,
        });
        return;
      }

      const generated = payload.draft;
      setSubject(generated.subject);
      setBody(generated.body);
      setTone(generated.tone);
      setStatus("draft");
      setGenerationMode("local_model_assisted");
      setGenerationProvider(generated.generationProvider);
      setModelIdentifier(generated.modelIdentifier);
      setGeneratedAt(generated.generatedAt);
      setPersonalizationSignals(generated.personalizationSignals);
      setEvidenceReferences(generated.evidenceReferences);
      setGenerationWarnings(generated.warnings);
      setWasEditedAfterAi(false);
      setFeedback({
        type: generated.warnings.length > 0 ? "warning" : "success",
        message: `Generated grounded ${generated.tone} draft (${generated.wordCount} words) using ${generated.generationProvider} (${generated.modelIdentifier}). Review and click Save Draft to persist.`,
      });
    } catch {
      setFeedback({
        type: "error",
        message:
          "Network error reaching /api/outreach/generate. You can continue writing and saving a manual draft.",
      });
    } finally {
      setGenerating(false);
    }
  }, [
    selectedFounder,
    candidateProfile,
    candidateRowId,
    selectedFounderEmailId,
    tone,
    effectiveProvider,
    selectedMatch,
  ]);

  const executeOrGuardAction = (action: PendingNavigationAction) => {
    if (hasUnsavedChanges) {
      setPendingAction(action);
      return;
    }

    switch (action.kind) {
      case "select_founder":
        onSelectFounderId(action.founderId);
        resetComposerForFounder(action.founderId);
        setFeedback(null);
        break;
      case "load_draft":
        applyDraftIntoEditor(action.draft);
        break;
      case "new_manual":
        if (selectedFounder) {
          resetComposerForFounder(selectedFounder.id);
          setFeedback({
            type: "success",
            message: "Started a new blank manual draft.",
          });
        }
        break;
      case "regenerate":
        void runGenerateRequest();
        break;
    }
  };

  const confirmDiscardPendingAction = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);

    switch (action.kind) {
      case "select_founder":
        onSelectFounderId(action.founderId);
        resetComposerForFounder(action.founderId);
        setFeedback(null);
        break;
      case "load_draft":
        applyDraftIntoEditor(action.draft);
        break;
      case "new_manual":
        if (selectedFounder) {
          resetComposerForFounder(selectedFounder.id);
          setFeedback({
            type: "success",
            message: "Cleared editor for a new manual draft.",
          });
        }
        break;
      case "regenerate":
        void runGenerateRequest();
        break;
    }
  };

  const handleSaveDraft = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedFounder) return;

    if (!subject.trim() || !body.trim()) {
      setFeedback({
        type: "error",
        message: "Both subject and email body are required to save a draft.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const nextMode: DraftGenerationMode =
      generationProvider && !wasEditedAfterAi
        ? "local_model_assisted"
        : "manual_edited";

    const fallbackSignals: PersonalizationSignal[] =
      personalizationSignals.length > 0
        ? personalizationSignals
        : [
            {
              signalType: "manual_authoring",
              label: `Manually authored for ${selectedFounder.fullName}${selectedStartup ? ` (${selectedStartup.name})` : ""}`,
              evidenceUrl: selectedStartup?.websiteUrl ?? null,
              sourceEntity: "founder",
            },
          ];

    try {
      const repo = getOutreachDraftRepository();
      const saved = await repo.saveDraft({
        id: activeDraftId ?? undefined,
        candidateId: candidateRowId,
        founderId: selectedFounder.id,
        founderEmailId: selectedFounderEmailId || null,
        matchId: null,
        subject: subject.trim(),
        body: body.trim(),
        generationMode: nextMode,
        tone,
        personalizationSignals: fallbackSignals,
        evidenceReferences,
        generationProvider,
        modelIdentifier,
        generatedAt,
        status,
      });

      setActiveDraftId(saved.draft.id);
      setGenerationMode(saved.draft.generationMode);
      setPersistenceMode(saved.mode);
      setSavedBaseline({
        draftId: saved.draft.id,
        founderId: saved.draft.founderId,
        founderEmailId: saved.draft.founderEmailId ?? "",
        subject: saved.draft.subject,
        body: saved.draft.body,
        tone: saved.draft.tone ?? tone,
        status: saved.draft.status,
      });
      setPendingAction(null);

      const [refreshed, refreshedEvents] = await Promise.all([
        repo.listDrafts(),
        getOutreachEventRepository().listAllEvents(),
      ]);
      setSavedDrafts(refreshed.drafts);
      setOutreachEvents(refreshedEvents.events);

      setFeedback({
        type: "success",
        message: saved.notice ?? "Draft saved cleanly.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to save outreach draft.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    const repo = getOutreachDraftRepository();
    const res = await repo.deleteDraft(draftId);
    setPersistenceMode(res.mode);
    const [refreshed, refreshedEvents] = await Promise.all([
      repo.listDrafts(),
      getOutreachEventRepository().listAllEvents(),
    ]);
    setSavedDrafts(refreshed.drafts);
    setOutreachEvents(refreshedEvents.events);
    if (activeDraftId === draftId && selectedFounder) {
      resetComposerForFounder(selectedFounder.id);
    }
    setFeedback({
      type: "success",
      message: res.notice ?? "Draft deleted.",
    });
  };

  const activeSavedDraft = React.useMemo(
    () =>
      activeDraftId
        ? savedDrafts.find((d) => d.id === activeDraftId) ?? null
        : null,
    [savedDrafts, activeDraftId]
  );

  const activeDraftEvents = React.useMemo(
    () =>
      activeDraftId
        ? outreachEvents.filter((ev) => ev.draftId === activeDraftId)
        : [],
    [outreachEvents, activeDraftId]
  );

  const handleDispatchCompleted = React.useCallback(
    async (recordedEvents: OutreachEvent[], accepted: boolean) => {
      const eventRepo = getOutreachEventRepository();
      const updated = await eventRepo.saveEventsBatch(recordedEvents);
      setOutreachEvents(updated.events);

      if (accepted && activeDraftId) {
        const draftRepo = getOutreachDraftRepository();
        const statusResult = await draftRepo.markDraftStatus(
          activeDraftId,
          "test_sent"
        );
        setPersistenceMode(statusResult.mode);
        const refreshedDrafts = await draftRepo.listDrafts();
        setSavedDrafts(refreshedDrafts.drafts);
        setStatus("test_sent");
        setSavedBaseline((prev) => ({ ...prev, status: "test_sent" }));
        if (!statusResult.persistedToSupabase && statusResult.notice) {
          setFeedback({
            type: "warning",
            message: statusResult.notice,
          });
        }
      }
    },
    [activeDraftId]
  );

  const wordCount = React.useMemo(() => countWords(body), [body]);
  const visibleSavedDrafts = React.useMemo(() => {
    if (draftScopeFilter === "all") return savedDrafts;
    if (!selectedFounder) return [];
    return savedDrafts.filter((d) => d.founderId === selectedFounder.id);
  }, [savedDrafts, draftScopeFilter, selectedFounder]);

  const founderById = React.useMemo(
    () => new Map(founders.map((f) => [f.id, f])),
    [founders]
  );

  const selectedEmailObj = selectedFounderEmails.find(
    (em) => em.id === selectedFounderEmailId
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Model Status Strip */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-editorial text-2xl font-medium tracking-tight text-foreground">
              Email Studio — Grounded Cold Email Composer
            </h2>
            <Badge variant="neutral">
              {persistenceMode === "supabase"
                ? "Supabase Connected"
                : "Local Draft Mode"}
            </Badge>
            <Badge variant="outline">
              Controlled Test Send · Candidate Only
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Generate or manually compose grounded networking emails backed by
            your profile, deterministic match reasons, and verified startup/founder
            evidence.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void loadProviderStatuses()}
            disabled={statusLoading}
          >
            <RefreshCw
              className={`size-3 ${statusLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh LLM Status</span>
          </Button>
        </div>
      </section>

      {/* Candidate Profile Readiness Banner (if missing/incomplete) */}
      {profileLoaded &&
        (!candidateProfile || candidateProfile.fullName.trim().length < 2) && (
          <Card className="border-status-inferred-border bg-status-inferred-bg/40">
            <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-foreground">
                  Candidate onboarding profile not saved yet
                </p>
                <p className="text-muted-foreground">
                  Complete your profile to unlock compatibility scores and
                  AI-personalized drafts grounded in your skills, projects, and
                  CV. Manual drafting works immediately below.
                </p>
              </div>
              <Link
                href="/profile"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Complete My Profile
              </Link>
            </CardContent>
          </Card>
        )}

      {/* Model Configuration State Card */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <Cpu className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Local / Open-Weight Inference State
                </span>
                {statusLoading ? (
                  <Badge variant="neutral">Checking server runtime...</Badge>
                ) : activeProviderStatus?.available ? (
                  <Badge variant="verified">
                    Ready · {activeProviderStatus.provider}
                  </Badge>
                ) : (
                  <Badge variant="inferred">
                    Unavailable · Manual Drafting Active
                  </Badge>
                )}
                {activeProviderStatus?.model && (
                  <span className="font-mono text-xs text-muted-foreground">
                    model: {activeProviderStatus.model}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {activeProviderStatus?.message ??
                  "Checking configured inference provider..."}
              </p>
              {activeProviderStatus?.setupHint && (
                <p className="font-mono text-[11px] text-foreground">
                  Setup: {activeProviderStatus.setupHint}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Label htmlFor="llm-provider-select" className="text-xs">
              Provider
            </Label>
            <select
              id="llm-provider-select"
              value={effectiveProvider}
              onChange={(e) =>
                setSelectedProvider(e.target.value as LlmProviderId)
              }
              className="h-9 rounded-xl border border-white/12 bg-[#111827]/90 px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
            >
              <option value="ollama">Ollama (Local Open-Weight)</option>
              <option value="openai_compatible">
                OpenAI-Compatible Runtime
              </option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Main Studio Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Founder Selector */}
        <div className="space-y-3 lg:col-span-4">
          <Card>
            <CardContent className="space-y-3 p-3.5">
              <div className="space-y-1">
                <Label htmlFor="studio-search" className="text-xs">
                  Select a founder
                </Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                  <Input
                    id="studio-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter founder or startup..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: `All (${founders.length})` },
                    { key: "with_email", label: "Has Email" },
                    {
                      key: "with_drafts",
                      label: `Drafted (${savedDrafts.length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setDirectoryFilter(item.key)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      directoryFilter === item.key
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="max-h-[720px] space-y-2 overflow-y-auto pr-1">
            {sortedFounders.length === 0 ? (
              <Card>
                <CardContent className="p-5 text-center text-xs text-muted-foreground">
                  No founders match the current filter.
                </CardContent>
              </Card>
            ) : (
              sortedFounders.map((founder) => {
                const startup = startupById.get(founder.startupId);
                if (!startup) return null;
                const match = matchByFounderId.get(founder.id);
                const emails = emailsByFounderId.get(founder.id) ?? [];
                const primaryEmail = emails[0];
                const founderDrafts = draftsByFounderId.get(founder.id) ?? [];
                const isSelected = selectedFounder?.id === founder.id;

                return (
                  <Card
                    key={founder.id}
                    onClick={() => {
                      if (founder.id !== selectedFounder?.id) {
                        executeOrGuardAction({
                          kind: "select_founder",
                          founderId: founder.id,
                        });
                      }
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "border-primary ring-1 ring-primary/20"
                        : "hover:border-foreground/30"
                    }`}
                  >
                    <CardHeader className="space-y-1.5 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm">
                            {founder.fullName}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {founder.roleTitle} ·{" "}
                            <span className="font-medium text-foreground">
                              {startup.name}
                            </span>
                          </CardDescription>
                        </div>
                        {match ? (
                          <Badge
                            variant={
                              match.overallScore >= 65
                                ? "verified"
                                : match.overallScore >= 40
                                  ? "neutral"
                                  : "outline"
                            }
                          >
                            {Math.round(match.overallScore)}/100
                          </Badge>
                        ) : (
                          <Badge variant="outline">{startup.industry}</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {primaryEmail ? (
                          <span className="inline-flex items-center gap-1 text-foreground">
                            <Mail className="size-3" />
                            {primaryEmail.emailAddress}
                          </span>
                        ) : (
                          <span>No email recorded yet</span>
                        )}
                        {founderDrafts.length > 0 && (
                          <span>
                            · {founderDrafts.length} saved draft
                            {founderDrafts.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </CardHeader>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Studio Composer, Personalization Panel & Saved Drafts */}
        {selectedFounder && selectedStartup && (
          <div className="space-y-5 lg:col-span-8">
            {/* Target Summary + Match & Evidence Coverage */}
            <Card>
              <CardHeader className="space-y-3 border-b border-border pb-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <CardTitle className="text-lg">
                      {selectedFounder.fullName}
                    </CardTitle>
                    <CardDescription className="text-sm">
                      {selectedFounder.roleTitle} at{" "}
                      <Link
                        href={`/discover/${selectedStartup.slug}`}
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {selectedStartup.name}
                      </Link>{" "}
                      · {selectedStartup.industry} ·{" "}
                      {getStageLabel(selectedStartup.stage)} ·{" "}
                      {selectedStartup.hqCity ?? "India"}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/founders/${selectedFounder.id}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "xs",
                      })}
                    >
                      Founder Profile
                    </Link>
                    {onSwitchToResearch && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => onSwitchToResearch(selectedFounder.id)}
                      >
                        Contact Research
                      </Button>
                    )}
                  </div>
                </div>

                {/* Match Score & Evidence Coverage Row */}
                {selectedMatch ? (
                  <div className="grid gap-3 rounded-md border border-border bg-surface-subtle/50 p-3 sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Compatibility Score
                      </p>
                      <p className="font-mono text-lg font-semibold text-foreground">
                        {Math.round(selectedMatch.overallScore)} / 100
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Evidence Coverage
                      </p>
                      <p className="font-mono text-lg font-semibold text-foreground">
                        {Math.round(selectedMatch.evidenceCoveragePercentage)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Top Grounded Signals
                      </p>
                      <p className="text-xs text-foreground">
                        {selectedMatch.matchedSignals.length > 0
                          ? selectedMatch.matchedSignals.slice(0, 3).join(", ")
                          : "Startup-level alignment only"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Save your onboarding profile under{" "}
                    <Link
                      href="/profile"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      My Profile
                    </Link>{" "}
                    to compute deterministic compatibility score and match
                    coverage for {selectedFounder.fullName}.
                  </p>
                )}
              </CardHeader>

              {/* Composer Controls & Form */}
              <CardContent className="space-y-4 pt-5">
                {/* Unsaved Edits Guard Banner */}
                {pendingAction && (
                  <div
                    role="alert"
                    className="flex flex-col justify-between gap-3 rounded-md border border-status-inferred-border bg-status-inferred-bg p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-inferred-fg" />
                      <div>
                        <p className="font-semibold text-foreground">
                          Unsaved draft edits detected
                        </p>
                        <p className="text-muted-foreground">
                          Save your current changes first, or confirm to discard
                          unsaved edits and continue.
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="xs"
                        onClick={() => void handleSaveDraft()}
                      >
                        Save First
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={confirmDiscardPendingAction}
                      >
                        Discard &amp; Continue
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setPendingAction(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Feedback Banner */}
                {feedback && (
                  <div
                    role={feedback.type === "error" ? "alert" : "status"}
                    className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
                      feedback.type === "error"
                        ? "border-destructive/30 bg-destructive/5 text-destructive"
                        : feedback.type === "warning"
                          ? "border-status-inferred-border bg-status-inferred-bg text-status-inferred-fg"
                          : "border-status-verified-border bg-status-verified-bg text-status-verified-fg"
                    }`}
                  >
                    {feedback.type === "error" ? (
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    ) : feedback.type === "warning" ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    )}
                    <div className="space-y-1">
                      <p className="font-medium">{feedback.message}</p>
                      {feedback.hint && (
                        <p className="font-mono text-[11px]">{feedback.hint}</p>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveDraft} className="space-y-4">
                  {/* Recipient Email + Tone + Status Row */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="draft-email-select" className="text-xs">
                        Target founder email
                      </Label>
                      <select
                        id="draft-email-select"
                        value={selectedFounderEmailId}
                        onChange={(e) =>
                          setSelectedFounderEmailId(e.target.value)
                        }
                        className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                      >
                        <option value="">
                          None selected ({selectedFounderEmails.length} available)
                        </option>
                        {selectedFounderEmails.map((em) => (
                          <option key={em.id} value={em.id}>
                            {em.emailAddress} (
                            {getDiscoveryMethodLabel(em.discoveryMethod)})
                          </option>
                        ))}
                      </select>
                      {selectedEmailObj?.discoveryMethod ===
                        "pattern_inferred" && (
                        <p className="text-[11px] text-status-inferred-fg">
                          Pattern-inferred address — verify before external use.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="draft-tone-select" className="text-xs">
                        Tone variation
                      </Label>
                      <select
                        id="draft-tone-select"
                        value={tone}
                        onChange={(e) => setTone(e.target.value as EmailTone)}
                        className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                      >
                        <option value="professional">Professional</option>
                        <option value="concise">Concise</option>
                        <option value="conversational">Conversational</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="draft-status-select" className="text-xs">
                        Draft status
                      </Label>
                      <select
                        id="draft-status-select"
                        value={status}
                        onChange={(e) =>
                          setStatus(e.target.value as OutreachDraftStatus)
                        }
                        className="flex h-9 w-full rounded-xl border border-white/12 bg-[#111827]/90 px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                      >
                        <option value="draft">Draft</option>
                        <option value="ready">Ready for review</option>
                        {status === "test_sent" && (
                          <option value="test_sent">Test sent</option>
                        )}
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                  </div>

                  {/* Action Toolbar */}
                  <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          generating ||
                          (statusLoading && selectedProvider === null)
                        }
                        onClick={() => {
                          if (body.trim().length > 0 && hasUnsavedChanges) {
                            executeOrGuardAction({ kind: "regenerate" });
                          } else {
                            void runGenerateRequest();
                          }
                        }}
                      >
                        {generating ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="size-3.5" />
                        )}
                        <span>
                          {generating
                            ? "Generating..."
                            : body.trim().length > 0
                              ? "Regenerate Email"
                              : "Generate Email"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={generating}
                        onClick={() =>
                          executeOrGuardAction({ kind: "new_manual" })
                        }
                      >
                        <FilePlus2 className="size-3.5" />
                        <span>New Manual Draft</span>
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      {hasUnsavedChanges && (
                        <Badge variant="inferred">Unsaved edits</Badge>
                      )}
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        disabled={saving || generating}
                      >
                        {saving ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Save className="size-3.5" />
                        )}
                        <span>{activeDraftId ? "Update Draft" : "Save Draft"}</span>
                      </Button>
                    </div>
                  </div>

                  {/* Subject Input */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="draft-subject">Email subject</Label>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <Badge variant="outline">
                          {getModeLabel(generationMode)}
                        </Badge>
                        {modelIdentifier && (
                          <span className="font-mono">
                            {generationProvider}: {modelIdentifier}
                          </span>
                        )}
                      </div>
                    </div>
                    <Input
                      id="draft-subject"
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        if (generationProvider) setWasEditedAfterAi(true);
                      }}
                      placeholder={`e.g. Backend Engineering Internship / ${selectedStartup.name}`}
                    />
                  </div>

                  {/* Body Textarea */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="draft-body">Email body</Label>
                      <span
                        className={`font-mono text-xs ${
                          wordCount === 0
                            ? "text-muted-foreground"
                            : wordCount >= 100 && wordCount <= 160
                              ? "text-status-verified-fg"
                              : "text-status-inferred-fg"
                        }`}
                      >
                        {wordCount} words (target 100–160)
                      </span>
                    </div>
                    <Textarea
                      id="draft-body"
                      rows={9}
                      value={body}
                      onChange={(e) => {
                        setBody(e.target.value);
                        if (generationProvider) setWasEditedAfterAi(true);
                      }}
                      placeholder={`Write a concise, grounded outreach email to ${selectedFounder.fullName}, or click "Generate Email" when your local LLM is active...`}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Founder emails, bulk campaigns, and automated follow-ups
                      are disabled. Use Controlled Test Sending below to send a
                      test copy solely to your configured candidate email.
                    </p>
                  </div>

                  {/* Warnings from Grounded Validator */}
                  {generationWarnings.length > 0 && (
                    <div className="space-y-1 rounded-md border border-status-inferred-border bg-status-inferred-bg/40 p-3 text-xs text-foreground">
                      <p className="font-semibold">Grounding &amp; Quality Notes</p>
                      <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                        {generationWarnings.map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* Personalization & Evidence Panel */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="size-4 text-muted-foreground" />
                  <span>Personalization &amp; Grounded Evidence Panel</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Traceability showing why facts were included and which source
                  records anchor this draft.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {personalizationSignals.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Personalization Signals ({personalizationSignals.length})
                    </p>
                    <div className="space-y-1.5">
                      {personalizationSignals.map((sig, idx) => (
                        <div
                          key={`${sig.signalType}-${idx}`}
                          className="flex flex-col justify-between gap-1 rounded border border-border bg-surface-subtle/40 px-3 py-2 text-xs sm:flex-row sm:items-center"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{sig.signalType}</Badge>
                            <span className="text-foreground">{sig.label}</span>
                          </div>
                          {sig.evidenceUrl && (
                            <a
                              href={sig.evidenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] underline underline-offset-4"
                            >
                              <span>Source</span>
                              <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {evidenceReferences.length > 0
                      ? `Cited Evidence Records (${evidenceReferences.length})`
                      : `Available Catalog Evidence for ${selectedFounder.fullName} & ${selectedStartup.name} (${selectedFounderEvidence.length})`}
                  </p>
                  {(evidenceReferences.length > 0
                    ? evidenceReferences
                    : selectedFounderEvidence.map((ev) => ({
                        evidenceId: ev.id,
                        entityType: ev.entityType,
                        sourceTitle: ev.sourceTitle,
                        sourceUrl: ev.sourceUrl,
                        excerpt: ev.excerpt,
                      }))
                  ).map((ev) => (
                    <div
                      key={ev.evidenceId}
                      className="space-y-1 rounded border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="neutral">
                            {ev.entityType === "founder"
                              ? "Founder"
                              : ev.entityType === "startup"
                                ? "Startup"
                                : "Email"}
                          </Badge>
                          <span className="font-medium text-foreground">
                            {ev.sourceTitle ?? getSourceKindLabel("company_website")}
                          </span>
                        </div>
                        {ev.sourceUrl && (
                          <a
                            href={ev.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] underline underline-offset-4"
                          >
                            <span>URL</span>
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-muted-foreground">{ev.excerpt}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Saved Drafts List */}
            <Card>
              <CardHeader className="flex flex-col justify-between gap-2 pb-3 sm:flex-row sm:items-center">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <PenLine className="size-4 text-muted-foreground" />
                    <span>Saved Drafts</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Reload any saved draft into the editor without sending.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraftScopeFilter("founder")}
                    className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                      draftScopeFilter === "founder"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    This Founder ({draftsByFounderId.get(selectedFounder.id)?.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftScopeFilter("all")}
                    className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                      draftScopeFilter === "all"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All Founders ({savedDrafts.length})
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {visibleSavedDrafts.length === 0 ? (
                  <p className="rounded border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No saved drafts yet
                    {draftScopeFilter === "founder"
                      ? ` for ${selectedFounder.fullName}`
                      : ""}
                    . Generate or compose a draft above and click Save Draft.
                  </p>
                ) : (
                  visibleSavedDrafts.map((draft) => {
                    const draftFounder = founderById.get(draft.founderId);
                    const draftStartup = draftFounder
                      ? startupById.get(draftFounder.startupId)
                      : null;
                    const isActive = activeDraftId === draft.id;

                    return (
                      <div
                        key={draft.id}
                        className={`flex flex-col justify-between gap-3 rounded-md border p-3 sm:flex-row sm:items-start ${
                          isActive
                            ? "border-primary bg-surface-subtle/50"
                            : "border-border"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {draft.subject}
                            </span>
                            <Badge variant={getStatusBadgeVariant(draft.status)}>
                              {draft.status}
                            </Badge>
                            <Badge variant="outline">
                              {getModeLabel(draft.generationMode)}
                            </Badge>
                            {draft.tone && (
                              <Badge variant="neutral">{draft.tone}</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {draftFounder?.fullName ?? "Founder"}
                            {draftStartup ? ` · ${draftStartup.name}` : ""}
                            {draft.modelIdentifier
                              ? ` · ${draft.generationProvider}:${draft.modelIdentifier}`
                              : ""}
                            {" · Updated "}
                            {new Date(draft.updatedAt).toLocaleString()}
                          </p>
                          <p className="line-clamp-2 text-xs text-muted-foreground">
                            {draft.body}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              executeOrGuardAction({
                                kind: "load_draft",
                                draft,
                              })
                            }
                          >
                            Load in Editor
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-label="Delete saved draft"
                            onClick={() => void handleDeleteDraft(draft.id)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Controlled Test Dispatch & Draft Activity Timeline */}
            <TestSendAndActivityPanel
              key={activeSavedDraft?.id ?? "no-saved-draft"}
              activeDraft={activeSavedDraft}
              hasUnsavedChanges={hasUnsavedChanges}
              founder={selectedFounder}
              startup={selectedStartup}
              events={activeDraftEvents}
              smtpStatus={smtpStatus}
              smtpStatusLoading={smtpStatusLoading}
              onRefreshSmtpStatus={() => void loadSmtpStatus()}
              onDispatchCompleted={handleDispatchCompleted}
            />
          </div>
        )}
      </div>
    </div>
  );
}
