import { NextResponse } from "next/server";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";
import {
  createAdminSupabaseClient,
  createAuthenticatedServerSupabaseClient,
} from "@/lib/supabase/server";
import {
  getTestSendStatusPayload,
  handleControlledTestSendRequest,
  SlidingWindowRateLimiter,
} from "@/services/outreach/test-send-handler";
import type { Json } from "@/types";

const globalRateLimiter = new SlidingWindowRateLimiter();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  const status = getTestSendStatusPayload();
  return NextResponse.json(status);
}

export async function POST(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
  const clientKey = forwardedFor.split(",")[0]?.trim() || "local";

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        accepted: false,
        code: "INVALID_JSON",
        error: "Invalid JSON request body.",
      },
      { status: 400 }
    );
  }

  const catalog = loadCuratedCatalog();

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const userScopedSupabase = bearerToken
    ? createAuthenticatedServerSupabaseClient(bearerToken)
    : null;
  const supabase = userScopedSupabase ?? createAdminSupabaseClient();

  let resolvedOwnerUserId: string | null = null;
  let draftExistsInSupabase = false;
  if (userScopedSupabase) {
    try {
      const { data: authData } = await userScopedSupabase.auth.getUser();
      resolvedOwnerUserId = authData.user?.id ?? null;
    } catch {
      resolvedOwnerUserId = null;
    }
  }

  const result = await handleControlledTestSendRequest({
    clientKey,
    rawBody,
    rateLimiter: globalRateLimiter,
    resolveCatalogTarget: (founderId) => {
      const founder =
        catalog.founders.find((f) => f.id === founderId) ?? null;
      const startup = founder
        ? catalog.startups.find((s) => s.id === founder.startupId) ?? null
        : null;
      const founderEmailAddresses = catalog.founderEmails
        .filter((em) => em.founderId === founderId)
        .map((em) => em.emailAddress);

      return { founder, startup, founderEmailAddresses };
    },
    loadAuthoritativeDraft: supabase
      ? async (draftId) => {
          try {
            const { data, error } = await supabase
              .from("outreach_drafts")
              .select("id, user_id, candidate_id, founder_id, subject, body, status")
              .eq("id", draftId)
              .maybeSingle();
            if (error || !data) {
              draftExistsInSupabase = false;
              return null;
            }
            draftExistsInSupabase = true;
            if (data.user_id && !resolvedOwnerUserId) {
              resolvedOwnerUserId = data.user_id;
            }
            return {
              id: data.id,
              candidateId: data.candidate_id,
              founderId: data.founder_id,
              subject: data.subject,
              body: data.body,
              status: data.status,
            };
          } catch {
            draftExistsInSupabase = false;
            return null;
          }
        }
      : undefined,
    persistEvent: supabase
      ? async (event) => {
          if (!UUID_REGEX.test(event.candidateId)) {
            return { persisted: false };
          }
          if (!draftExistsInSupabase) {
            return {
              persisted: false,
              warning:
                "Draft is not saved to Cloud Sync yet; activity event recorded locally.",
            };
          }
          const ownerUserId = event.userId ?? resolvedOwnerUserId ?? null;
          try {
            const { error } = await supabase.from("outreach_events").insert({
              id: event.id,
              ...(ownerUserId ? { user_id: ownerUserId } : {}),
              draft_id: event.draftId,
              candidate_id: event.candidateId,
              founder_id: event.founderId,
              event_type: event.eventType,
              status: event.status,
              recipient_email: event.recipientEmail,
              is_test_send: event.isTestSend,
              provider: event.provider,
              smtp_message_id: event.smtpMessageId,
              error_code: event.errorCode,
              error_message: event.errorMessage,
              metadata: event.metadata as unknown as Json,
              notes: event.notes,
              occurred_at: event.occurredAt,
            });
            if (error) {
              return {
                persisted: false,
                warning: `Supabase event log unavailable (${error.message}). Event recorded locally instead.`,
              };
            }
            return { persisted: true };
          } catch {
            return {
              persisted: false,
              warning: "Supabase activity insert failed cleanly; event stored locally.",
            };
          }
        }
      : undefined,
    markDraftTestSent: supabase
      ? async (draftId) => {
          const { error } = await supabase
            .from("outreach_drafts")
            .update({
              status: "test_sent",
              last_edited_at: new Date().toISOString(),
            })
            .eq("id", draftId);
          if (error) {
            throw new Error(error.message);
          }
        }
      : undefined,
  });

  return NextResponse.json(result.body, { status: result.status });
}
