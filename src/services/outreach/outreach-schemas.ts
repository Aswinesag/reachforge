import { z } from "zod";
import {
  candidateOnboardingProfileSchema,
  draftEvidenceReferenceSchema,
  emailToneSchema,
  llmProviderIdSchema,
  outreachDraftStatusSchema,
  personalizationSignalSchema,
} from "../../types/domain";
import { founderMatchRecommendationSchema } from "../matching/matching-schemas";

export const generatedEmailResultSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  body: z.string().trim().min(40).max(2500),
  tone: emailToneSchema,
  personalizationSignals: z.array(personalizationSignalSchema).min(1),
  evidenceReferences: z.array(draftEvidenceReferenceSchema),
  generationProvider: llmProviderIdSchema,
  modelIdentifier: z.string().trim().min(1),
  generatedAt: z.string().datetime(),
  draftStatus: outreachDraftStatusSchema.default("draft"),
  wordCount: z.number().int().nonnegative(),
  warnings: z.array(z.string()).default([]),
});

const normalizedSourceEntitySchema = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const lower = value.trim().toLowerCase();
  if (
    lower === "candidate" ||
    lower === "user" ||
    lower === "applicant" ||
    lower === "student"
  ) {
    return "candidate";
  }
  if (
    lower === "startup" ||
    lower === "company" ||
    lower === "organization" ||
    lower === "product"
  ) {
    return "startup";
  }
  if (
    lower === "founder" ||
    lower === "ceo" ||
    lower === "cto" ||
    lower === "person"
  ) {
    return "founder";
  }
  if (lower === "match" || lower === "matching" || lower === "overlap") {
    return "match";
  }
  return undefined;
}, z.enum(["candidate", "startup", "founder", "match"]).optional());

export const rawLlmEmailOutputSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  body: z.string().trim().min(40).max(2500),
  personalizationSignals: z
    .array(
      z.object({
        signalType: z
          .string()
          .trim()
          .min(1)
          .max(60)
          .catch("startup_domain"),
        label: z.string().trim().min(1).max(260),
        evidenceId: z.string().trim().nullable().optional(),
        sourceEntity: normalizedSourceEntitySchema,
      })
    )
    .max(10)
    .default([]),
  usedEvidenceIds: z.array(z.string().trim()).max(15).default([]),
});

export const generateEmailRequestSchema = z.object({
  founderId: z.string().uuid(),
  founderEmailId: z.string().uuid().nullable().optional(),
  tone: emailToneSchema.default("professional"),
  provider: llmProviderIdSchema.optional(),
  candidateProfile: candidateOnboardingProfileSchema,
  candidateId: z.string().trim().min(1).max(100).optional(),
  match: founderMatchRecommendationSchema.optional(),
});

export const saveOutreachDraftInputSchema = z.object({
  id: z.string().uuid().optional(),
  candidateId: z.string().trim().min(1),
  founderId: z.string().uuid(),
  founderEmailId: z.string().uuid().nullable(),
  matchId: z.string().uuid().nullable(),
  subject: z.string().trim().min(1, "Subject is required.").max(180),
  body: z.string().trim().min(1, "Email body is required.").max(4000),
  generationMode: z.enum([
    "deterministic_template",
    "manual_edited",
    "local_model_assisted",
  ]),
  tone: emailToneSchema.nullable(),
  personalizationSignals: z.array(personalizationSignalSchema),
  evidenceReferences: z.array(draftEvidenceReferenceSchema),
  generationProvider: llmProviderIdSchema.nullable(),
  modelIdentifier: z.string().nullable(),
  generatedAt: z.string().datetime().nullable(),
  status: outreachDraftStatusSchema,
});

export const llmProviderPublicStatusSchema = z.object({
  provider: llmProviderIdSchema,
  label: z.string(),
  configured: z.boolean(),
  available: z.boolean(),
  model: z.string().nullable(),
  message: z.string(),
  setupHint: z.string().nullable(),
});

export type GeneratedEmailResult = z.infer<typeof generatedEmailResultSchema>;
export type RawLlmEmailOutput = z.infer<typeof rawLlmEmailOutputSchema>;
export type GenerateEmailRequest = z.infer<typeof generateEmailRequestSchema>;
export type SaveOutreachDraftInput = z.infer<
  typeof saveOutreachDraftInputSchema
>;
export type LlmProviderPublicStatus = z.infer<
  typeof llmProviderPublicStatusSchema
>;

export const testSendDraftSnapshotSchema = z.object({
  id: z.string().uuid(),
  candidateId: z.string().trim().min(1),
  founderId: z.string().uuid(),
  subject: z.string().trim().min(1, "Draft subject cannot be empty.").max(180),
  body: z.string().trim().min(1, "Draft body cannot be empty.").max(4000),
  status: outreachDraftStatusSchema,
});

export const testSendRequestSchema = z.object({
  draftId: z.string().uuid(),
  founderId: z.string().uuid(),
  confirmed: z.literal(true, {
    message: "Explicit user confirmation is required before test dispatch.",
  }),
  requestedRecipient: z.string().trim().max(254).optional(),
  draftSnapshot: testSendDraftSnapshotSchema.optional(),
});

export const smtpPublicStatusSchema = z.object({
  configured: z.boolean(),
  recipientConfigured: z.boolean(),
  testRecipientEmail: z.string().email().nullable(),
  recipientError: z.string().nullable(),
  smtpConfigured: z.boolean(),
  smtpError: z.string().nullable(),
  isLocalSmtp: z.boolean(),
  mailpitWebUrl: z.string().url(),
});

export type TestSendDraftSnapshot = z.infer<
  typeof testSendDraftSnapshotSchema
>;
export type TestSendRequest = z.infer<typeof testSendRequestSchema>;
export type SmtpPublicStatus = z.infer<typeof smtpPublicStatusSchema>;
