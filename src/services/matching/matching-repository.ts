import type { FounderMatchRecommendation } from "./matching-schemas";

export interface MatchSnapshotStore {
  readonly mode: "transient_local" | "supabase";
  listSavedMatches(candidateId: string): Promise<FounderMatchRecommendation[]>;
  saveMatches(
    candidateId: string,
    matches: FounderMatchRecommendation[]
  ): Promise<void>;
}

const MATCH_CACHE_KEY_PREFIX = "reachforge.matches_snapshot.v1.";

/**
 * Transient client-side snapshot adapter for localStorage candidates who do not
 * yet have a persistent Supabase UUID.
 */
export class TransientLocalMatchRepository implements MatchSnapshotStore {
  readonly mode = "transient_local" as const;

  async listSavedMatches(
    candidateId: string
  ): Promise<FounderMatchRecommendation[]> {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(
        `${MATCH_CACHE_KEY_PREFIX}${candidateId}`
      );
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveMatches(
    candidateId: string,
    matches: FounderMatchRecommendation[]
  ): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        `${MATCH_CACHE_KEY_PREFIX}${candidateId}`,
        JSON.stringify(matches)
      );
    } catch {
      // Ignore storage quota errors for transient match cache
    }
  }
}
