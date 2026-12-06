import { z } from "zod";
import {
  founderSchema,
  sourceEvidenceSchema,
  startupSchema,
} from "../../types/domain";

export const matchDimensionKeySchema = z.enum([
  "skills",
  "projects",
  "experience_role",
  "industry",
  "stage",
  "location",
]);

export const dimensionAvailabilityStateSchema = z.enum([
  "evaluated_match",
  "evaluated_partial",
  "evaluated_mismatch",
  "candidate_missing",
  "candidate_preference_unspecified",
  "startup_missing",
  "founder_missing",
]);

export const matchConfidenceStatusSchema = z.enum([
  "high",
  "moderate",
  "provisional",
  "insufficient_data",
]);

export const dimensionEvaluationSchema = z.object({
  dimension: matchDimensionKeySchema,
  label: z.string().min(1),
  weight: z.number().nonnegative(),
  earnedPoints: z.number().nonnegative(),
  normalizedScore: z.number().min(0).max(100).nullable(),
  isApplicable: z.boolean(),
  availabilityState: dimensionAvailabilityStateSchema,
  matchedSignals: z.array(z.string()),
  missingSignals: z.array(z.string()),
  reasons: z.array(z.string()),
});

export const structuredMatchReasonSchema = z.object({
  dimension: matchDimensionKeySchema,
  impact: z.enum(["positive", "partial", "neutral_missing", "mismatch"]),
  summary: z.string().min(1),
});

export const sourceEvidenceReferenceSchema = z.object({
  id: z.string().uuid(),
  entityType: z.enum(["startup", "founder"]),
  sourceKind: sourceEvidenceSchema.shape.sourceKind,
  sourceTitle: z.string().nullable(),
  sourceUrl: z.string().url().nullable(),
});

export const matchComponentScoresSchema = z.object({
  skillsOverlap: z.number().min(0).max(100).nullable(),
  projectRelevance: z.number().min(0).max(100).nullable(),
  experienceAndRole: z.number().min(0).max(100).nullable(),
  industryPreference: z.number().min(0).max(100).nullable(),
  startupStagePreference: z.number().min(0).max(100).nullable(),
  locationPreference: z.number().min(0).max(100).nullable(),
});

export const founderMatchRecommendationSchema = z.object({
  founderId: z.string().uuid(),
  startupId: z.string().uuid(),
  candidateId: z.string().min(1),
  overallScore: z.number().min(0).max(100),
  evidenceCoveragePercentage: z.number().min(0).max(100),
  applicableWeight: z.number().min(0).max(100),
  totalWeight: z.number().positive(),
  componentScores: matchComponentScoresSchema,
  dimensions: z.array(dimensionEvaluationSchema),
  reasons: z.array(structuredMatchReasonSchema),
  matchedSignals: z.array(z.string()),
  missingSignals: z.array(z.string()),
  sourceEvidenceRefs: z.array(sourceEvidenceReferenceSchema),
  confidenceStatus: matchConfidenceStatusSchema,
  computedAt: z.string().datetime(),
  modelVersion: z.string().min(1),
});

export const rankedFounderMatchViewSchema = z.object({
  match: founderMatchRecommendationSchema,
  founder: founderSchema,
  startup: startupSchema,
});

export type MatchDimensionKey = z.infer<typeof matchDimensionKeySchema>;
export type DimensionAvailabilityState = z.infer<
  typeof dimensionAvailabilityStateSchema
>;
export type MatchConfidenceStatus = z.infer<typeof matchConfidenceStatusSchema>;
export type DimensionEvaluation = z.infer<typeof dimensionEvaluationSchema>;
export type StructuredMatchReason = z.infer<typeof structuredMatchReasonSchema>;
export type SourceEvidenceReference = z.infer<
  typeof sourceEvidenceReferenceSchema
>;
export type MatchComponentScores = z.infer<typeof matchComponentScoresSchema>;
export type FounderMatchRecommendation = z.infer<
  typeof founderMatchRecommendationSchema
>;
export type RankedFounderMatchView = z.infer<typeof rankedFounderMatchViewSchema>;
