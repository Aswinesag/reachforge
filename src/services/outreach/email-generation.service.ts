import type { EmailTone } from "../../types/database";
import type {
  CandidateOnboardingProfile,
  Founder,
  FounderEmail,
  SourceEvidence,
  Startup,
} from "../../types/domain";
import type { FounderMatchRecommendation } from "../matching/matching-schemas";
import {
  buildEmailGenerationContext,
  type EmailGenerationContext,
} from "./context-builder";
import type { LlmProviderAdapter } from "./llm-adapter";
import type { GeneratedEmailResult } from "./outreach-schemas";
import { buildEmailGenerationPrompt } from "./prompt-builder";
import { validateAndNormalizeModelOutput } from "./response-validator";

export interface GenerateGroundedEmailInput {
  candidate: CandidateOnboardingProfile;
  candidateId?: string;
  startup: Startup;
  founder: Founder;
  founderEmail?: FounderEmail | null;
  match?: FounderMatchRecommendation | null;
  startupEvidence: SourceEvidence[];
  founderEvidence: SourceEvidence[];
  emailEvidence?: SourceEvidence[];
  tone: EmailTone;
  adapter: LlmProviderAdapter;
  generatedAt?: string;
}

export interface GroundedEmailGenerationResponse {
  result: GeneratedEmailResult;
  context: EmailGenerationContext;
}

/**
 * Orchestrates evidence-grounded cold-email generation without touching React UI
 * or silently substituting fabricated templates when an LLM provider fails.
 */
export async function generateGroundedColdEmail(
  input: GenerateGroundedEmailInput
): Promise<GroundedEmailGenerationResponse> {
  const context = buildEmailGenerationContext({
    candidate: input.candidate,
    candidateId: input.candidateId,
    startup: input.startup,
    founder: input.founder,
    founderEmail: input.founderEmail,
    match: input.match,
    startupEvidence: input.startupEvidence,
    founderEvidence: input.founderEvidence,
    emailEvidence: input.emailEvidence,
  });

  const prompt = buildEmailGenerationPrompt(context, input.tone);
  const rawResponse = await input.adapter.generate(prompt);

  const result = validateAndNormalizeModelOutput(rawResponse.rawText, {
    context,
    tone: input.tone,
    provider: rawResponse.provider,
    modelIdentifier: rawResponse.modelIdentifier,
    generatedAt: input.generatedAt,
  });

  return { result, context };
}
