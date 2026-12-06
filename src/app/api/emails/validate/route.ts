import { NextResponse } from "next/server";
import { z } from "zod";
import { loadCuratedCatalog } from "@/lib/seed/load-seed";
import { validateFounderEmailServer } from "@/services/email/email-validation.service";
import { emailDiscoveryMethodSchema } from "@/types";

const validateEmailRequestSchema = z.object({
  founderId: z.string().uuid(),
  emailAddress: z.string().trim().min(1).max(254),
  discoveryMethod: emailDiscoveryMethodSchema,
  hasPublicSourceEvidence: z.boolean().default(false),
});

// Simple in-memory sliding window rate limit to prevent unrestricted DNS proxy abuse
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;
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

export async function POST(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
  const clientKey = forwardedFor.split(",")[0]?.trim() || "local";

  if (isRateLimited(clientKey)) {
    return NextResponse.json(
      { error: "Too many DNS validation requests. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = validateEmailRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid email validation request.",
      },
      { status: 400 }
    );
  }

  const { founderId, emailAddress, discoveryMethod, hasPublicSourceEvidence } =
    parsed.data;

  // Restrict lookups strictly to founders present in our catalog
  const catalog = loadCuratedCatalog();
  const founder = catalog.founders.find((f) => f.id === founderId);
  if (!founder) {
    return NextResponse.json(
      { error: "Unknown founderId; DNS validation is restricted to catalog founders." },
      { status: 404 }
    );
  }

  const startup = catalog.startups.find((s) => s.id === founder.startupId);
  const emailDomain = emailAddress.split("@")[1]?.trim().toLowerCase() ?? "";

  // Restrict non-candidate-supplied DNS checks to the startup's documented domain
  if (
    discoveryMethod !== "candidate_supplied" &&
    startup?.domain &&
    emailDomain &&
    emailDomain !== startup.domain.toLowerCase()
  ) {
    return NextResponse.json(
      {
        error: `Domain "${emailDomain}" does not match ${startup.name}'s documented domain (${startup.domain}). Use "Candidate supplied" if verifying an alternate domain.`,
      },
      { status: 400 }
    );
  }

  const result = await validateFounderEmailServer({
    emailAddress,
    discoveryMethod,
    hasPublicSourceEvidence,
  });

  return NextResponse.json(result);
}
