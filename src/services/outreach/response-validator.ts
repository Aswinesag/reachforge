import type { EmailTone, LlmProviderId } from "../../types/database";
import type {
  DraftEvidenceReference,
  PersonalizationSignal,
} from "../../types/domain";
import type { EmailGenerationContext } from "./context-builder";
import {
  generatedEmailResultSchema,
  rawLlmEmailOutputSchema,
  type GeneratedEmailResult,
} from "./outreach-schemas";

export class MalformedModelOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedModelOutputError";
  }
}

export interface ValidateModelOutputMeta {
  context: EmailGenerationContext;
  tone: EmailTone;
  provider: LlmProviderId;
  modelIdentifier: string;
  generatedAt?: string;
}

const UNFILLED_PLACEHOLDER_PATTERN =
  /\[(?:founder|company|startup|role|your\s*name|insert|name|date)[^\]]*\]|\{\{[^}]+\}\}/i;

export function countWords(text: string): number {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  return tokens.length;
}

function extractJsonObjectText(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new MalformedModelOutputError("Model returned an empty response.");
  }

  // Strip optional markdown code fences if an open-weight model wrapped JSON
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new MalformedModelOutputError(
      "Model response did not contain a valid JSON object."
    );
  }

  return candidate.slice(firstBrace, lastBrace + 1);
}

function repairJsonStringQuirks(jsonText: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i += 1) {
    const ch = jsonText[i] ?? "";

    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === "\r") {
        if (jsonText[i + 1] === "\n") {
          i += 1;
        }
        out += "\\n";
        continue;
      }
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = true;
    }
    out += ch;
  }

  return out.replace(/,\s*([}\]])/g, "$1");
}

/**
 * Validates raw LLM JSON output against Phase 6 schemas, strips any hallucinated
 * evidence IDs or URLs, resolves verified SourceEvidence provenance, and adds
 * transparent quality/coverage warnings without fabricating missing facts.
 */
export function validateAndNormalizeModelOutput(
  rawText: string,
  meta: ValidateModelOutputMeta
): GeneratedEmailResult {
  const jsonSlice = extractJsonObjectText(rawText);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonSlice);
  } catch {
    try {
      parsedJson = JSON.parse(repairJsonStringQuirks(jsonSlice));
    } catch {
      throw new MalformedModelOutputError(
        "Model output could not be parsed as valid JSON."
      );
    }
  }

  const parsedRaw = rawLlmEmailOutputSchema.safeParse(parsedJson);
  if (!parsedRaw.success) {
    throw new MalformedModelOutputError(
      parsedRaw.error.issues[0]?.message ??
        "Model JSON failed structural validation."
    );
  }

  const subject = parsedRaw.data.subject.replace(/\s+/g, " ").trim();
  const body = parsedRaw.data.body.trim();

  if (UNFILLED_PLACEHOLDER_PATTERN.test(subject)) {
    throw new MalformedModelOutputError(
      "Model left unfilled template placeholders in the email subject."
    );
  }

  if (UNFILLED_PLACEHOLDER_PATTERN.test(body)) {
    throw new MalformedModelOutputError(
      "Model left unfilled template placeholders in the email body."
    );
  }

  const wordCount = countWords(body);
  if (wordCount < 30 || wordCount > 380) {
    throw new MalformedModelOutputError(
      `Model output length (${wordCount} words) fell outside safe draft bounds (30–380 words).`
    );
  }

  const { context, tone, provider, modelIdentifier } = meta;
  const generatedAt = meta.generatedAt ?? new Date().toISOString();

  const evidenceMap = new Map<string, DraftEvidenceReference>(
    context.availableEvidence.map((ev) => [ev.evidenceId, ev])
  );

  // Whitelist usedEvidenceIds strictly against verified context evidence
  const verifiedEvidenceRefs: DraftEvidenceReference[] = [];
  const seenRefIds = new Set<string>();
  let droppedInvalidEvidenceCount = 0;

  for (const candidateId of parsedRaw.data.usedEvidenceIds) {
    const matchedRef = evidenceMap.get(candidateId);
    if (!matchedRef) {
      droppedInvalidEvidenceCount += 1;
      continue;
    }
    if (!seenRefIds.has(matchedRef.evidenceId)) {
      seenRefIds.add(matchedRef.evidenceId);
      verifiedEvidenceRefs.push(matchedRef);
    }
  }

  // Normalize personalizationSignals, resolving URLs ONLY from verified evidence
  const normalizedSignals: PersonalizationSignal[] = [];
  for (const sig of parsedRaw.data.personalizationSignals) {
    const ref = sig.evidenceId ? evidenceMap.get(sig.evidenceId) : undefined;
    if (sig.evidenceId && !ref) {
      droppedInvalidEvidenceCount += 1;
    }
    if (ref && !seenRefIds.has(ref.evidenceId)) {
      seenRefIds.add(ref.evidenceId);
      verifiedEvidenceRefs.push(ref);
    }

    normalizedSignals.push({
      signalType: sig.signalType,
      label: sig.label,
      evidenceUrl: ref ? ref.sourceUrl : null,
      evidenceId: ref ? ref.evidenceId : null,
      sourceEntity:
        sig.sourceEntity ??
        (ref?.entityType === "founder" ? "founder" : "startup"),
    });
  }

  // Ensure at least one honest personalization signal is always present for UI traceability
  if (normalizedSignals.length === 0) {
    const primaryEvidence = verifiedEvidenceRefs[0] ?? context.availableEvidence[0];
    if (primaryEvidence) {
      if (!seenRefIds.has(primaryEvidence.evidenceId)) {
        seenRefIds.add(primaryEvidence.evidenceId);
        verifiedEvidenceRefs.push(primaryEvidence);
      }
      normalizedSignals.push({
        signalType:
          primaryEvidence.entityType === "founder"
            ? "founder_background"
            : "startup_domain",
        label:
          primaryEvidence.sourceTitle ??
          `${context.startup.name} documented research`,
        evidenceUrl: primaryEvidence.sourceUrl,
        evidenceId: primaryEvidence.evidenceId,
        sourceEntity:
          primaryEvidence.entityType === "founder" ? "founder" : "startup",
      });
    } else {
      normalizedSignals.push({
        signalType: "startup_domain",
        label: `${context.startup.name} (${context.startup.industry}) catalog profile`,
        evidenceUrl: context.startup.websiteUrl,
        evidenceId: null,
        sourceEntity: "startup",
      });
    }
  }

  const warnings: string[] = [];
  if (wordCount < 100 || wordCount > 160) {
    warnings.push(
      `Draft is ${wordCount} words (target range is 100–160 words). Review or tighten before saving.`
    );
  }
  if (context.founder.personalizationScope === "startup_fallback") {
    warnings.push(
      "Limited verified founder background available; personalization focused on startup-level evidence."
    );
  }
  if (!context.startup.techStackDocumented) {
    warnings.push(
      `No documented tech stack on ${context.startup.name}; avoid assuming specific frameworks in edits.`
    );
  }
  if (context.founderEmail?.discoveryMethod === "pattern_inferred") {
    warnings.push(
      "Selected recipient address is pattern-inferred rather than publicly confirmed."
    );
  }
  if (droppedInvalidEvidenceCount > 0) {
    warnings.push(
      "Unrecognized model evidence IDs were discarded during verification."
    );
  }

  return generatedEmailResultSchema.parse({
    subject,
    body,
    tone,
    personalizationSignals: normalizedSignals,
    evidenceReferences: verifiedEvidenceRefs,
    generationProvider: provider,
    modelIdentifier,
    generatedAt,
    draftStatus: "draft",
    wordCount,
    warnings,
  });
}
