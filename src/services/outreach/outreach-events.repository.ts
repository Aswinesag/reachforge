import { z } from "zod";
import { createBrowserSupabaseClient } from "../../lib/supabase/client";
import { isSupabaseConfigured } from "../../lib/supabase/config";
import { getAuthenticatedUserFromClient } from "../../lib/supabase/session-helper";
import type {
  Json,
  OutreachEvent,
  OutreachEventStatus,
  OutreachEventType,
} from "../../types";
import { outreachEventSchema } from "../../types";

export type EventPersistenceMode = "local_draft" | "supabase";

export interface LoadedOutreachEvents {
  events: OutreachEvent[];
  mode: EventPersistenceMode;
  notice?: string;
}

export interface RecordedOutreachEventResult {
  event: OutreachEvent;
  mode: EventPersistenceMode;
  persistedToSupabase: boolean;
  notice?: string;
}

export interface RecordOutreachEventInput {
  id?: string;
  userId?: string | null;
  draftId: string;
  candidateId: string;
  founderId: string;
  eventType: OutreachEventType;
  status?: OutreachEventStatus;
  recipientEmail?: string | null;
  isTestSend?: boolean;
  provider?: string | null;
  smtpMessageId?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  notes?: string | null;
  occurredAt?: string;
}

export interface OutreachEventRepository {
  readonly mode: EventPersistenceMode;
  listEventsForDraft(draftId: string): Promise<LoadedOutreachEvents>;
  listAllEvents(): Promise<LoadedOutreachEvents>;
  recordEvent(
    input: RecordOutreachEventInput
  ): Promise<RecordedOutreachEventResult>;
  saveEventsBatch(events: OutreachEvent[]): Promise<LoadedOutreachEvents>;
  clearEvents(): Promise<void>;
}

const LOCAL_EVENTS_STORAGE_KEY = "reachforge.outreach_events.v1";
const storedEventListSchema = z.array(outreachEventSchema);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createEventUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const r = (Math.random() * 16) | 0;
    const v = char === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Strips any disallowed keys such as email body text or credential fields from
 * metadata so OutreachEvent records remain strictly non-sensitive audit entries.
 */
export function sanitizeEventMetadata(
  raw?: Record<string, string | number | boolean | null>
): Record<string, string | number | boolean | null> {
  if (!raw) return {};
  const blockedKeys = new Set([
    "body",
    "html",
    "text",
    "password",
    "pass",
    "secret",
    "token",
    "apikey",
    "smtp_password",
    "authorization",
  ]);
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (blockedKeys.has(key.toLowerCase())) continue;
    safe[key] = typeof val === "string" ? val.slice(0, 180) : val;
  }
  return safe;
}

export function buildOutreachEventRecord(
  input: RecordOutreachEventInput,
  nowIso = new Date().toISOString()
): OutreachEvent {
  const isTestEvent =
    input.isTestSend ??
    (input.eventType === "test_send_requested" ||
      input.eventType === "test_send_accepted" ||
      input.eventType === "test_send_failed" ||
      input.eventType === "test_email_sent");

  return outreachEventSchema.parse({
    id: input.id ?? createEventUuid(),
    userId: input.userId ?? null,
    draftId: input.draftId,
    candidateId: input.candidateId,
    founderId: input.founderId,
    eventType: input.eventType,
    status: input.status ?? "recorded",
    recipientEmail: input.recipientEmail ?? null,
    isTestSend: isTestEvent,
    provider: input.provider ?? null,
    smtpMessageId: input.smtpMessageId ?? null,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage ?? null,
    metadata: sanitizeEventMetadata(input.metadata),
    notes: input.notes ?? null,
    occurredAt: input.occurredAt ?? nowIso,
    createdAt: nowIso,
  });
}

function readLocalEventArray(): { events: OutreachEvent[]; notice?: string } {
  if (typeof window === "undefined") {
    return { events: [] };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_EVENTS_STORAGE_KEY);
    if (!raw) return { events: [] };
    const parsed = storedEventListSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return {
        events: [],
        notice:
          "Saved local activity history could not be validated and was ignored.",
      };
    }
    const sorted = [...parsed.data].sort((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    );
    return { events: sorted };
  } catch {
    return {
      events: [],
      notice: "Unable to read local browser storage for activity events.",
    };
  }
}

function writeLocalEventArray(events: OutreachEvent[]): void {
  if (typeof window === "undefined") return;
  const sorted = [...events].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt)
  );
  window.localStorage.setItem(LOCAL_EVENTS_STORAGE_KEY, JSON.stringify(sorted));
}

export class LocalDraftOutreachEventRepository
  implements OutreachEventRepository
{
  readonly mode = "local_draft" as const;

  async listAllEvents(): Promise<LoadedOutreachEvents> {
    const { events, notice } = readLocalEventArray();
    return { events, mode: this.mode, notice };
  }

  async listEventsForDraft(draftId: string): Promise<LoadedOutreachEvents> {
    const { events, notice } = readLocalEventArray();
    return {
      events: events.filter((ev) => ev.draftId === draftId),
      mode: this.mode,
      notice,
    };
  }

  async recordEvent(
    input: RecordOutreachEventInput
  ): Promise<RecordedOutreachEventResult> {
    const record = buildOutreachEventRecord(input);
    const { events } = readLocalEventArray();
    const next = [record, ...events.filter((ev) => ev.id !== record.id)];
    writeLocalEventArray(next);
    return {
      event: record,
      mode: this.mode,
      persistedToSupabase: false,
    };
  }

  async saveEventsBatch(
    incoming: OutreachEvent[]
  ): Promise<LoadedOutreachEvents> {
    const { events } = readLocalEventArray();
    const byId = new Map<string, OutreachEvent>();
    for (const ev of events) byId.set(ev.id, ev);
    for (const ev of incoming) {
      byId.set(ev.id, outreachEventSchema.parse(ev));
    }
    const merged = Array.from(byId.values()).sort((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    );
    writeLocalEventArray(merged);
    return { events: merged, mode: this.mode };
  }

  async clearEvents(): Promise<void> {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_EVENTS_STORAGE_KEY);
    }
  }
}

export type BrowserSupabaseLike = ReturnType<typeof createBrowserSupabaseClient>;

/**
 * Supabase-backed OutreachEvent repository (public anon client only, never service role).
 * Accepts an optional client factory for deterministic mocked Supabase tests.
 */
export class SupabaseOutreachEventRepository
  implements OutreachEventRepository
{
  readonly mode = "supabase" as const;
  private readonly localMirror = new LocalDraftOutreachEventRepository();
  private readonly getClient: () => BrowserSupabaseLike;

  constructor(getClient: () => BrowserSupabaseLike = createBrowserSupabaseClient) {
    this.getClient = getClient;
  }

  private mapRow(row: Record<string, unknown>): OutreachEvent | null {
    const parsed = outreachEventSchema.safeParse({
      id: row.id,
      userId: row.user_id ?? null,
      draftId: row.draft_id,
      candidateId: row.candidate_id,
      founderId: row.founder_id,
      eventType: row.event_type,
      status: row.status ?? "recorded",
      recipientEmail: row.recipient_email ?? null,
      isTestSend: Boolean(row.is_test_send),
      provider: row.provider ?? null,
      smtpMessageId: row.smtp_message_id ?? null,
      errorCode: row.error_code ?? null,
      errorMessage: row.error_message ?? null,
      metadata:
        row.metadata &&
        typeof row.metadata === "object" &&
        !Array.isArray(row.metadata)
          ? row.metadata
          : {},
      notes: row.notes ?? null,
      occurredAt: row.occurred_at,
      createdAt: row.created_at,
    });
    return parsed.success ? parsed.data : null;
  }

  async listAllEvents(): Promise<LoadedOutreachEvents> {
    const localResult = await this.localMirror.listAllEvents();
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

    const baseQuery = client.from("outreach_events").select("*");
    const { data, error } = await (
      session.userId ? baseQuery.eq("user_id", session.userId) : baseQuery
    )
      .order("occurred_at", { ascending: false })
      .limit(200);

    if (error || !data) {
      return {
        ...localResult,
        mode: "local_draft",
        notice: error
          ? `Supabase activity query failed (${error.message}); showing local browser events.`
          : localResult.notice,
      };
    }

    const mapped = data
      .map((row) => this.mapRow(row as unknown as Record<string, unknown>))
      .filter((ev): ev is OutreachEvent => ev !== null);

    if (mapped.length === 0 && localResult.events.length > 0) {
      return localResult;
    }

    return {
      events: mapped,
      mode: "supabase",
    };
  }

  async listEventsForDraft(draftId: string): Promise<LoadedOutreachEvents> {
    const all = await this.listAllEvents();
    return {
      ...all,
      events: all.events.filter((ev) => ev.draftId === draftId),
    };
  }

  async recordEvent(
    input: RecordOutreachEventInput
  ): Promise<RecordedOutreachEventResult> {
    const localRecorded = await this.localMirror.recordEvent(input);
    const client = this.getClient();
    if (!client) {
      return localRecorded;
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return localRecorded;
    }

    if (!UUID_REGEX.test(localRecorded.event.candidateId)) {
      return localRecorded;
    }

    const ev = localRecorded.event;
    const ownerUserId = input.userId ?? session.userId ?? null;
    const { error } = await client.from("outreach_events").insert({
      id: ev.id,
      ...(ownerUserId ? { user_id: ownerUserId } : {}),
      draft_id: ev.draftId,
      candidate_id: ev.candidateId,
      founder_id: ev.founderId,
      event_type: ev.eventType,
      status: ev.status,
      recipient_email: ev.recipientEmail,
      is_test_send: ev.isTestSend,
      provider: ev.provider,
      smtp_message_id: ev.smtpMessageId,
      error_code: ev.errorCode,
      error_message: ev.errorMessage,
      metadata: ev.metadata as unknown as Json,
      notes: ev.notes,
      occurred_at: ev.occurredAt,
    });

    if (error) {
      return {
        event: ev,
        mode: "local_draft",
        persistedToSupabase: false,
        notice: `Supabase activity log failed (${error.message}); event stored in Local Draft Mode only.`,
      };
    }

    return {
      event: ownerUserId ? { ...ev, userId: ownerUserId } : ev,
      mode: "supabase",
      persistedToSupabase: true,
    };
  }

  async saveEventsBatch(
    incoming: OutreachEvent[]
  ): Promise<LoadedOutreachEvents> {
    return this.localMirror.saveEventsBatch(incoming);
  }

  async clearEvents(): Promise<void> {
    await this.localMirror.clearEvents();
  }
}

export function getOutreachEventRepository(): OutreachEventRepository {
  if (isSupabaseConfigured()) {
    return new SupabaseOutreachEventRepository();
  }
  return new LocalDraftOutreachEventRepository();
}
