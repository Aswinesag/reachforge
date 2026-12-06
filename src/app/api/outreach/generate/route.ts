import { NextResponse } from "next/server";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";
import { evaluateFounderMatch } from "@/services/matching/matching-engine";
import { buildEmailGenerationContext } from "@/services/outreach/context-builder";
import { generateGroundedColdEmail } from "@/services/outreach/email-generation.service";
import {
  getConfiguredLlmAdapter,
  listLlmProviderStatuses,
  LlmAdapterError,
} from "@/services/outreach/llm-adapter";
import { generateEmailRequestSchema } from "@/services/outreach/outreach-schemas";
import { PromptBudgetExceededError } from "@/services/outreach/prompt-builder";
import { MalformedModelOutputError } from "@/services/outreach/response-validator";

// Server-side sliding window rate limit to prevent inference abuse
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 15;
const requestTimestampsByKey = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = (requestTimestampsByKey.get(clientKey) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    requestTimestampsByKey.set(clientKey, timestamps);
    return true;
  }
  timestamps.push(now);
  requestTimestampsByKey.set(clientKey, timestamps);
  return false;
}

export async function GET() {
  const statuses = await listLlmProviderStatuses();
  return NextResponse.json(statuses);
}

export async function POST(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
  const clientKey = forwardedFor.split(",")[0]?.trim() || "local";

  if (isRateLimited(clientKey)) {
    return NextResponse.json(
      {
        code: "RATE_LIMITED",
        error: "Too many draft generation requests. Please wait a minute before trying again.",
      },
      { status: 429 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = generateEmailRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "INVALID_INPUT",
        error:
          parsed.error.issues[0]?.message ??
          "Invalid email generation request payload.",
      },
      { status: 400 }
    );
  }

  const { founderId, founderEmailId, tone, provider, candidateProfile, candidateId } =
    parsed.data;

  // Load authoritative catalog records on the server (never trust client-supplied startup/founder text)
  const catalog = loadCuratedCatalog();
  const founder = catalog.founders.find((f) => f.id === founderId);
  if (!founder) {
    return NextResponse.json(
      {
        code: "UNKNOWN_FOUNDER",
        error: "Unknown founderId; generation is restricted to researched catalog founders.",
      },
      { status: 404 }
    );
  }

  const startup = catalog.startups.find((s) => s.id === founder.startupId);
  if (!startup) {
    return NextResponse.json(
      {
        code: "UNKNOWN_STARTUP",
        error: "Associated startup record could not be resolved.",
      },
      { status: 404 }
    );
  }

  const startupEvidence = catalog.evidence.filter(
    (ev) => ev.entityType === "startup" && ev.startupId === startup.id
  );
  const founderEvidence = catalog.evidence.filter(
    (ev) => ev.entityType === "founder" && ev.founderId === founder.id
  );
  const founderEmail = founderEmailId
    ? catalog.founderEmails.find(
        (em) => em.id === founderEmailId && em.founderId === founder.id
      ) ?? null
    : null;
  const emailEvidence = founderEmail
    ? catalog.evidence.filter(
        (ev) =>
          ev.entityType === "founder_email" &&
          ev.founderEmailId === founderEmail.id
      )
    : [];

  // Recompute match deterministically on the server from validated candidate profile + seed catalog
  const match = evaluateFounderMatch({
    candidate: candidateProfile,
    candidateId: candidateId ?? "local-candidate",
    startup,
    founder,
    startupEvidence,
    founderEvidence,
  });

  const adapter = getConfiguredLlmAdapter(provider);

  try {
    const generated = await generateGroundedColdEmail({
      candidate: candidateProfile,
      candidateId: candidateId ?? "local-candidate",
      startup,
      founder,
      founderEmail,
      match,
      startupEvidence,
      founderEvidence,
      emailEvidence,
      tone,
      adapter,
    });

    return NextResponse.json({
      draft: generated.result,
      match,
      personalizationScope: generated.context.founder.personalizationScope,
    });
  } catch (error) {
    if (error instanceof LlmAdapterError) {
      const status =
        error.code === "MODEL_TIMEOUT"
          ? 504
          : error.code === "PROVIDER_NOT_CONFIGURED" ||
              error.code === "PROVIDER_UNAVAILABLE"
            ? 503
            : 502;
      return NextResponse.json(
        {
          code: error.code,
          provider: error.provider,
          error: error.message,
          setupHint: error.setupHint,
        },
        { status }
      );
    }

    if (error instanceof MalformedModelOutputError) {
      return NextResponse.json(
        {
          code: "MALFORMED_MODEL_OUTPUT",
          provider: adapter.providerId,
          error: `${error.message} You can retry generation or edit a manual draft directly.`,
        },
        { status: 422 }
      );
    }

    if (error instanceof PromptBudgetExceededError) {
      return NextResponse.json(
        {
          code: "PROMPT_TOO_LARGE",
          error: error.message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        code: "INTERNAL_ERROR",
        error: "Unexpected error while generating draft. Please try again or compose manually.",
      },
      { status: 500 }
    );
  }
}

export type ContextPreview = ReturnType<typeof buildEmailGenerationContext>;
