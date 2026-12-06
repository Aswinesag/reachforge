import type { Candidate, Founder, FounderMatch, Startup } from "../../types/domain";

export interface MatchingWeights {
  skills: number;
  domain: number;
  stage: number;
  role: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  skills: 0.4,
  domain: 0.25,
  stage: 0.15,
  role: 0.2,
};

/**
 * Modular compatibility scorer contract.
 * Core ranking operates deterministically from structured candidate, startup,
 * and founder attributes without requiring an external LLM.
 */
export interface MatchingEngine {
  readonly id: string;
  scoreFounder(input: {
    candidate: Candidate;
    startup: Startup;
    founder: Founder;
    weights?: MatchingWeights;
  }): FounderMatch;
}

export * from "./matching-config";
export * from "./matching-engine";
export * from "./matching-repository";
export * from "./matching-schemas";
