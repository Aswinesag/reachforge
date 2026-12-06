import type { Founder, OutreachEvent, Startup } from "../../types";
import { testSendRequestSchema } from "./outreach-schemas";
import {
  getPublicSmtpStatus,
  NodemailerSmtpAdapter,
  SmtpDispatchError,
  type RawSmtpEnvInput,
  type SmtpTransportAdapter,
} from "./smtp-adapter";
import { executeControlledTestSend } from "./test-send.service";

export const TEST_SEND_RATE_WINDOW_MS = 15 * 60 * 1000;
export const TEST_SEND_MAX_REQUESTS = 5;

export class SlidingWindowRateLimiter {
  private readonly timestampsByKey = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(
    windowMs = TEST_SEND_RATE_WINDOW_MS,
    maxRequests = TEST_SEND_MAX_REQUESTS
  ) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  checkAndConsume(key: string, now = Date.now()): {
    allowed: boolean;
    retryAfterSeconds: number;
  } {
    const valid = (this.timestampsByKey.get(key) ?? []).filter(
      (ts) => now - ts < this.windowMs
    );
    if (valid.length >= this.maxRequests) {
      this.timestampsByKey.set(key, valid);
      const oldest = valid[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((this.windowMs - (now - oldest)) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }
    valid.push(now);
    this.timestampsByKey.set(key, valid);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export interface TestSendResolvedCatalog {
  founder: Founder | null;
  startup: Startup | null;
  founderEmailAddresses: string[];
}

export interface TestSendDraftRecord {
  id: string;
  candidateId: string;
  founderId: string;
  subject: string;
  body: string;
  status: string;
}

export interface HandleTestSendDependencies {
  clientKey: string;
  rawBody: unknown;
  rateLimiter: SlidingWindowRateLimiter;
  resolveCatalogTarget: (founderId: string) => TestSendResolvedCatalog;
  loadAuthoritativeDraft?: (
    draftId: string
  ) => Promise<TestSendDraftRecord | null>;
  persistEvent?: (
    event: OutreachEvent
  ) => Promise<{ persisted: boolean; warning?: string }>;
  markDraftTestSent?: (draftId: string) => Promise<void>;
  smtpAdapter?: SmtpTransportAdapter;
  rawEnv?: RawSmtpEnvInput;
  nowMs?: number;
}

export interface HandleTestSendHttpResponse {
  status: number;
  body: Record<string, unknown>;
}

export function getTestSendStatusPayload(rawEnv: RawSmtpEnvInput = process.env) {
  return getPublicSmtpStatus(rawEnv);
}

/**
 * Framework-agnostic request handler for POST /api/outreach/test-send so both
 * Next.js route handlers and automated unit tests exercise the exact same
 * validation, rate-limiting, safety enforcement, and SMTP dispatch logic.
 */
export async function handleControlledTestSendRequest(
  deps: HandleTestSendDependencies
): Promise<HandleTestSendHttpResponse> {
  const rate = deps.rateLimiter.checkAndConsume(deps.clientKey, deps.nowMs);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        accepted: false,
        code: "RATE_LIMITED",
        error: `Test dispatch rate limit reached (max ${TEST_SEND_MAX_REQUESTS} attempts per 15 minutes). Retry in ${rate.retryAfterSeconds}s.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    };
  }

  const parsed = testSendRequestSchema.safeParse(deps.rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        accepted: false,
        code: "INVALID_INPUT",
        error:
          parsed.error.issues[0]?.message ??
          "Invalid test-send request payload.",
      },
    };
  }

  const { draftId, founderId, requestedRecipient, draftSnapshot } = parsed.data;
  const catalogTarget = deps.resolveCatalogTarget(founderId);

  if (!catalogTarget.founder) {
    return {
      status: 404,
      body: {
        accepted: false,
        code: "UNKNOWN_FOUNDER",
        error:
          "Unknown founderId; test dispatch is restricted to researched catalog founders.",
      },
    };
  }

  // Prefer server/Supabase authoritative draft when present; fallback to validated saved local draft snapshot
  const authoritativeDraft = deps.loadAuthoritativeDraft
    ? await deps.loadAuthoritativeDraft(draftId)
    : null;

  let resolvedDraft: TestSendDraftRecord | null = null;
  if (authoritativeDraft) {
    if (authoritativeDraft.founderId !== founderId) {
      return {
        status: 400,
        body: {
          accepted: false,
          code: "DRAFT_FOUNDER_MISMATCH",
          error: "Saved draft does not match the specified founder.",
        },
      };
    }
    resolvedDraft = authoritativeDraft;
  } else if (draftSnapshot) {
    if (draftSnapshot.id !== draftId || draftSnapshot.founderId !== founderId) {
      return {
        status: 400,
        body: {
          accepted: false,
          code: "DRAFT_SNAPSHOT_MISMATCH",
          error: "Provided draft snapshot does not match draftId and founderId.",
        },
      };
    }
    resolvedDraft = draftSnapshot;
  }

  if (!resolvedDraft) {
    return {
      status: 404,
      body: {
        accepted: false,
        code: "DRAFT_NOT_FOUND",
        error: "Save your draft before triggering a controlled test dispatch.",
      },
    };
  }

  const smtpAdapter = deps.smtpAdapter ?? new NodemailerSmtpAdapter();

  try {
    const outcome = await executeControlledTestSend({
      draft: resolvedDraft,
      founder: catalogTarget.founder,
      startup: catalogTarget.startup,
      founderEmailAddresses: catalogTarget.founderEmailAddresses,
      requestedRecipient,
      rawEnv: deps.rawEnv,
      smtpAdapter,
      persistEvent: deps.persistEvent,
      markDraftTestSent: deps.markDraftTestSent,
    });

    if (outcome.accepted) {
      return {
        status: 200,
        body: {
          accepted: true,
          message: outcome.message,
          recipientEmail: outcome.recipientEmail,
          provider: outcome.provider,
          smtpMessageId: outcome.smtpMessageId,
          events: outcome.events,
          persistenceWarning: outcome.persistenceWarning,
        },
      };
    }

    const failStatus = outcome.errorCode === "SMTP_TIMEOUT" ? 504 : 502;
    return {
      status: failStatus,
      body: {
        accepted: false,
        code: outcome.errorCode ?? "SMTP_CONNECTION_ERROR",
        error: outcome.message,
        recipientEmail: outcome.recipientEmail,
        provider: outcome.provider,
        events: outcome.events,
        persistenceWarning: outcome.persistenceWarning,
      },
    };
  } catch (error) {
    if (error instanceof SmtpDispatchError) {
      const httpStatus =
        error.code === "RECIPIENT_MISMATCH" ||
        error.code === "FOUNDER_RECIPIENT_FORBIDDEN"
          ? 403
          : error.code === "TEST_RECIPIENT_MISSING" ||
              error.code === "TEST_RECIPIENT_INVALID" ||
              error.code === "SMTP_NOT_CONFIGURED" ||
              error.code === "SMTP_CONFIG_INVALID"
            ? 503
            : error.code === "SMTP_TIMEOUT"
              ? 504
              : error.code === "SMTP_REJECTED"
                ? 400
                : 502;

      return {
        status: httpStatus,
        body: {
          accepted: false,
          code: error.code,
          error: error.message,
        },
      };
    }

    return {
      status: 500,
      body: {
        accepted: false,
        code: "INTERNAL_ERROR",
        error: "Unexpected server error while processing controlled test send.",
      },
    };
  }
}
