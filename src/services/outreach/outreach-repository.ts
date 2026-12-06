import { z } from "zod";
import { createBrowserSupabaseClient } from "../../lib/supabase/client";
import { isSupabaseConfigured } from "../../lib/supabase/config";
import { getAuthenticatedUserFromClient } from "../../lib/supabase/session-helper";
import {
  outreachDraftSchema,
  type Json,
  type OutreachDraft,
} from "../../types";
import {
  LocalDraftOutreachEventRepository,
  SupabaseOutreachEventRepository,
} from "./outreach-events.repository";
import {
  saveOutreachDraftInputSchema,
  type SaveOutreachDraftInput,
} from "./outreach-schemas";

export type OutreachPersistenceMode = "local_draft" | "supabase";

export interface LoadedOutreachDrafts {
  drafts: OutreachDraft[];
  mode: OutreachPersistenceMode;
  notice?: string;
}

export interface SavedOutreachDraftResult {
  draft: OutreachDraft;
  mode: OutreachPersistenceMode;
  notice?: string;
}

export interface MarkDraftStatusResult {
  mode: OutreachPersistenceMode;
  persistedToSupabase: boolean;
  notice?: string;
}

export interface OutreachDraftRepository {
  readonly mode: OutreachPersistenceMode;
  listDrafts(): Promise<LoadedOutreachDrafts>;
  saveDraft(input: SaveOutreachDraftInput): Promise<SavedOutreachDraftResult>;
  markDraftStatus(
    draftId: string,
    status: OutreachDraft["status"]
  ): Promise<MarkDraftStatusResult>;
  deleteDraft(draftId: string): Promise<{ mode: OutreachPersistenceMode; notice?: string }>;
  clearDrafts(): Promise<void>;
}

const LOCAL_DRAFTS_STORAGE_KEY = "reachforge.outreach_drafts.v1";
const storedDraftListSchema = z.array(outreachDraftSchema);

export function createDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const r = (Math.random() * 16) | 0;
    const v = char === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildOutreachDraftRecord(
  input: SaveOutreachDraftInput,
  existing?: OutreachDraft | null,
  nowIso = new Date().toISOString()
): OutreachDraft {
  const validated = saveOutreachDraftInputSchema.parse(input);
  const id = validated.id ?? existing?.id ?? createDraftUuid();

  return outreachDraftSchema.parse({
    id,
    candidateId: validated.candidateId,
    founderId: validated.founderId,
    founderEmailId: validated.founderEmailId,
    matchId: validated.matchId,
    subject: validated.subject,
    body: validated.body,
    generationMode: validated.generationMode,
    tone: validated.tone,
    personalizationSignals: validated.personalizationSignals,
    evidenceReferences: validated.evidenceReferences,
    generationProvider: validated.generationProvider,
    modelIdentifier: validated.modelIdentifier,
    generatedAt: validated.generatedAt,
    status: validated.status,
    lastEditedAt: nowIso,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  });
}

function readLocalDraftArray(): { drafts: OutreachDraft[]; notice?: string } {
  if (typeof window === "undefined") {
    return { drafts: [] };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_DRAFTS_STORAGE_KEY);
    if (!raw) return { drafts: [] };
    const parsed = storedDraftListSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return {
        drafts: [],
        notice: "Saved local outreach drafts could not be validated and were ignored.",
      };
    }
    const sorted = [...parsed.data].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    return { drafts: sorted };
  } catch {
    return {
      drafts: [],
      notice: "Unable to read local browser storage for outreach drafts.",
    };
  }
}

function writeLocalDraftArray(drafts: OutreachDraft[]): void {
  if (typeof window === "undefined") return;
  const sorted = [...drafts].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  window.localStorage.setItem(LOCAL_DRAFTS_STORAGE_KEY, JSON.stringify(sorted));
}

export function didDraftChange(
  previous: OutreachDraft,
  next: OutreachDraft
): boolean {
  return (
    previous.subject !== next.subject ||
    previous.body !== next.body ||
    previous.status !== next.status ||
    previous.tone !== next.tone ||
    previous.founderEmailId !== next.founderEmailId
  );
}

export class LocalDraftOutreachRepository implements OutreachDraftRepository {
  readonly mode = "local_draft" as const;
  private readonly eventRepo = new LocalDraftOutreachEventRepository();

  async listDrafts(): Promise<LoadedOutreachDrafts> {
    const { drafts, notice } = readLocalDraftArray();
    return { drafts, mode: this.mode, notice };
  }

  async saveDraft(
    input: SaveOutreachDraftInput
  ): Promise<SavedOutreachDraftResult> {
    const { drafts } = readLocalDraftArray();
    const existing = input.id
      ? drafts.find((d) => d.id === input.id) ?? null
      : null;
    const record = buildOutreachDraftRecord(input, existing);
    const nextDrafts = [
      record,
      ...drafts.filter((d) => d.id !== record.id),
    ];
    writeLocalDraftArray(nextDrafts);

    if (!existing) {
      await this.eventRepo.recordEvent({
        draftId: record.id,
        candidateId: record.candidateId,
        founderId: record.founderId,
        eventType: "draft_created",
        status: "recorded",
        metadata: {
          generationMode: record.generationMode,
          tone: record.tone,
          draftStatus: record.status,
        },
        notes: "Initial draft saved.",
        occurredAt: record.createdAt,
      });
    } else if (didDraftChange(existing, record)) {
      await this.eventRepo.recordEvent({
        draftId: record.id,
        candidateId: record.candidateId,
        founderId: record.founderId,
        eventType: "draft_updated",
        status: "recorded",
        metadata: {
          generationMode: record.generationMode,
          tone: record.tone,
          draftStatus: record.status,
        },
        notes: "Draft content or status updated.",
        occurredAt: record.updatedAt,
      });
    }

    return {
      draft: record,
      mode: this.mode,
      notice:
        "Draft saved locally in browser storage (Local Draft Mode). Test sends only go to your configured test recipient.",
    };
  }

  async markDraftStatus(
    draftId: string,
    status: OutreachDraft["status"]
  ): Promise<MarkDraftStatusResult> {
    const { drafts } = readLocalDraftArray();
    const existing = drafts.find((d) => d.id === draftId);
    if (!existing) {
      return {
        mode: this.mode,
        persistedToSupabase: false,
      };
    }
    const nowIso = new Date().toISOString();
    const updated: OutreachDraft = {
      ...existing,
      status,
      lastEditedAt: nowIso,
      updatedAt: nowIso,
    };
    writeLocalDraftArray([
      updated,
      ...drafts.filter((d) => d.id !== draftId),
    ]);
    return {
      mode: this.mode,
      persistedToSupabase: false,
    };
  }

  async deleteDraft(
    draftId: string
  ): Promise<{ mode: OutreachPersistenceMode; notice?: string }> {
    const { drafts } = readLocalDraftArray();
    const next = drafts.filter((d) => d.id !== draftId);
    writeLocalDraftArray(next);
    return { mode: this.mode, notice: "Draft removed from local storage." };
  }

  async clearDrafts(): Promise<void> {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_DRAFTS_STORAGE_KEY);
    }
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type BrowserSupabaseDraftClient = ReturnType<
  typeof createBrowserSupabaseClient
>;

/**
 * Supabase-backed adapter using the public anon client only (never service-role).
 * Falls back cleanly to Local Draft Mode when Supabase is absent, unauthenticated,
 * or candidate UUID has not been persisted to Supabase yet.
 */
export class SupabaseOutreachDraftRepository implements OutreachDraftRepository {
  readonly mode = "supabase" as const;
  private readonly localMirror = new LocalDraftOutreachRepository();
  private readonly eventRepo: SupabaseOutreachEventRepository;
  private readonly getClient: () => BrowserSupabaseDraftClient;

  constructor(
    getClient: () => BrowserSupabaseDraftClient = createBrowserSupabaseClient,
    eventRepo?: SupabaseOutreachEventRepository
  ) {
    this.getClient = getClient;
    this.eventRepo =
      eventRepo ?? new SupabaseOutreachEventRepository(getClient);
  }

  async listDrafts(): Promise<LoadedOutreachDrafts> {
    const localResult = await this.localMirror.listDrafts();
    const client = this.getClient();
    if (!client) {
      return localResult;
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return {
        ...localResult,
        mode: "local_draft",
      };
    }

    const baseQuery = client.from("outreach_drafts").select("*");
    const { data, error } = await (
      session.userId ? baseQuery.eq("user_id", session.userId) : baseQuery
    )
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error || !data) {
      return {
        ...localResult,
        mode: "local_draft",
        notice: error
          ? `Supabase drafts read failed (${error.message}); showing local drafts.`
          : localResult.notice,
      };
    }

    const mapped: OutreachDraft[] = [];
    for (const row of data) {
      const parsed = outreachDraftSchema.safeParse({
        id: row.id,
        userId: row.user_id ?? null,
        candidateId: row.candidate_id,
        founderId: row.founder_id,
        founderEmailId: row.founder_email_id,
        matchId: row.match_id,
        subject: row.subject,
        body: row.body,
        generationMode: row.generation_mode,
        tone: row.tone ?? null,
        personalizationSignals: Array.isArray(row.personalization_signals)
          ? row.personalization_signals
          : [],
        evidenceReferences: Array.isArray(row.evidence_references)
          ? row.evidence_references
          : [],
        generationProvider: row.generation_provider ?? null,
        modelIdentifier: row.model_identifier ?? null,
        generatedAt: row.generated_at ?? null,
        status: row.status,
        lastEditedAt: row.last_edited_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
      if (parsed.success) {
        mapped.push(parsed.data);
      }
    }

    if (mapped.length === 0 && localResult.drafts.length > 0) {
      return localResult;
    }

    return {
      drafts: mapped,
      mode: "supabase",
    };
  }

  async saveDraft(
    input: SaveOutreachDraftInput
  ): Promise<SavedOutreachDraftResult> {
    const localSaved = await this.localMirror.saveDraft(input);
    const client = this.getClient();
    if (!client) {
      return localSaved;
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return {
        ...localSaved,
        mode: "local_draft",
        notice:
          "Draft saved locally in Local Draft Mode. Sign in to sync drafts with Supabase PostgreSQL.",
      };
    }

    let resolvedCandidateId = localSaved.draft.candidateId;
    if (!UUID_REGEX.test(resolvedCandidateId) && session.userId) {
      const { data: candRow, error: candError } = await client
        .from("candidates")
        .select("id")
        .eq("user_id", session.userId)
        .limit(1)
        .maybeSingle();

      if (candError) {
        return {
          ...localSaved,
          mode: "local_draft",
          notice: `Supabase candidate lookup failed (${candError.message}). Saved in Local Draft Mode instead.`,
        };
      }
      if (!candRow?.id) {
        return {
          ...localSaved,
          mode: "local_draft",
          notice:
            "Save your Candidate Profile while signed in before syncing drafts to Supabase; saved in Local Draft Mode.",
        };
      }
      resolvedCandidateId = candRow.id;
    }

    if (!UUID_REGEX.test(resolvedCandidateId)) {
      return localSaved;
    }

    const record: OutreachDraft = {
      ...localSaved.draft,
      candidateId: resolvedCandidateId,
      ...(session.userId ? { userId: session.userId } : {}),
    };
    const payload = {
      id: record.id,
      ...(session.userId ? { user_id: session.userId } : {}),
      candidate_id: resolvedCandidateId,
      founder_id: record.founderId,
      founder_email_id: record.founderEmailId,
      match_id: record.matchId,
      subject: record.subject,
      body: record.body,
      generation_mode: record.generationMode,
      personalization_signals: record.personalizationSignals as unknown as Json,
      tone: record.tone,
      evidence_references: record.evidenceReferences as unknown as Json,
      generation_provider: record.generationProvider,
      model_identifier: record.modelIdentifier,
      generated_at: record.generatedAt,
      status: record.status,
      last_edited_at: record.lastEditedAt,
    };

    const isNew = !input.id;
    const { error } = await client
      .from("outreach_drafts")
      .upsert(payload, { onConflict: "id" });

    if (error) {
      return {
        ...localSaved,
        mode: "local_draft",
        notice: `Supabase draft save failed (${error.message}). Saved in Local Draft Mode instead.`,
      };
    }

    const eventResult = await this.eventRepo.recordEvent({
      userId: session.userId,
      draftId: record.id,
      candidateId: resolvedCandidateId,
      founderId: record.founderId,
      eventType: isNew ? "draft_created" : "draft_updated",
      status: "recorded",
      metadata: {
        generationMode: record.generationMode,
        tone: record.tone,
        draftStatus: record.status,
      },
      notes: isNew ? "Initial draft saved." : "Draft content or status updated.",
      occurredAt: record.updatedAt,
    });

    return {
      draft: record,
      mode: "supabase",
      notice: !eventResult.persistedToSupabase
        ? `Draft saved to Supabase PostgreSQL, while activity event fell back to Local Draft Mode (${eventResult.notice ?? "Supabase insert unavailable"}).`
        : "Draft saved to Supabase PostgreSQL.",
    };
  }

  async markDraftStatus(
    draftId: string,
    status: OutreachDraft["status"]
  ): Promise<MarkDraftStatusResult> {
    await this.localMirror.markDraftStatus(draftId, status);
    const localAfter = await this.localMirror.listDrafts();
    const localDraft = localAfter.drafts.find((d) => d.id === draftId);

    const client = this.getClient();
    if (!client) {
      return {
        mode: "local_draft",
        persistedToSupabase: false,
        notice: "Draft status updated in Local Draft Mode only.",
      };
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return {
        mode: "local_draft",
        persistedToSupabase: false,
        notice: "Sign in to sync draft status with Supabase. Updated locally.",
      };
    }

    if (localDraft && !UUID_REGEX.test(localDraft.candidateId) && !session.userId) {
      return {
        mode: "local_draft",
        persistedToSupabase: false,
        notice: "Draft status updated in Local Draft Mode only.",
      };
    }

    const updateQuery = client
      .from("outreach_drafts")
      .update({ status, last_edited_at: new Date().toISOString() })
      .eq("id", draftId);

    const { data, error } = await (
      session.userId ? updateQuery.eq("user_id", session.userId) : updateQuery
    )
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return {
        mode: "local_draft",
        persistedToSupabase: false,
        notice: error
          ? `Supabase draft status update failed (${error.message}). Status updated in Local Draft Mode only.`
          : "Supabase draft status update was not applied (missing row or permission denied). Status updated in Local Draft Mode only.",
      };
    }

    return {
      mode: "supabase",
      persistedToSupabase: true,
    };
  }

  async deleteDraft(
    draftId: string
  ): Promise<{ mode: OutreachPersistenceMode; notice?: string }> {
    await this.localMirror.deleteDraft(draftId);
    const client = this.getClient();
    if (!client) {
      return { mode: "local_draft", notice: "Draft removed locally." };
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return { mode: "local_draft", notice: "Draft removed locally." };
    }

    const deleteQuery = client.from("outreach_drafts").delete().eq("id", draftId);
    const { error } = await (
      session.userId ? deleteQuery.eq("user_id", session.userId) : deleteQuery
    );

    if (error) {
      return {
        mode: "local_draft",
        notice: `Supabase delete failed (${error.message}); removed locally.`,
      };
    }

    return { mode: "supabase", notice: "Draft deleted." };
  }

  async clearDrafts(): Promise<void> {
    await this.localMirror.clearDrafts();
  }
}

export function getOutreachDraftRepository(): OutreachDraftRepository {
  if (isSupabaseConfigured()) {
    return new SupabaseOutreachDraftRepository();
  }
  return new LocalDraftOutreachRepository();
}
