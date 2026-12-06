import { z } from "zod";
import { createBrowserSupabaseClient } from "../../lib/supabase/client";
import { isSupabaseConfigured } from "../../lib/supabase/config";
import { getAuthenticatedUserFromClient } from "../../lib/supabase/session-helper";
import {
  candidateOnboardingProfileSchema,
  type CandidateOnboardingProfile,
  type Json,
} from "../../types";

export type PersistenceMode = "local_draft" | "supabase";

export interface LoadedCandidateProfile {
  profile: CandidateOnboardingProfile | null;
  candidateId?: string | null;
  mode: PersistenceMode;
  updatedAt: string | null;
  notice?: string;
}

export interface SavedCandidateProfile {
  profile: CandidateOnboardingProfile;
  candidateId?: string | null;
  mode: PersistenceMode;
  updatedAt: string;
  notice?: string;
}

export interface CandidateProfileRepository {
  readonly mode: PersistenceMode;
  loadProfile(): Promise<LoadedCandidateProfile>;
  saveProfile(
    profile: CandidateOnboardingProfile
  ): Promise<SavedCandidateProfile>;
  clearProfile(): Promise<void>;
}

const LOCAL_STORAGE_KEY = "reachforge.candidate_profile.v1";

const storedLocalDraftSchema = z.object({
  profile: candidateOnboardingProfileSchema,
  updatedAt: z.string(),
});

/**
 * Browser-local draft persistence adapter used whenever Supabase credentials
 * are absent or unreachable. Explicitly communicates local-only storage.
 */
export class LocalDraftCandidateRepository implements CandidateProfileRepository {
  readonly mode = "local_draft" as const;

  async loadProfile(): Promise<LoadedCandidateProfile> {
    if (typeof window === "undefined") {
      return { profile: null, mode: this.mode, updatedAt: null };
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) {
        return { profile: null, mode: this.mode, updatedAt: null };
      }
      const parsed = storedLocalDraftSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return {
          profile: null,
          mode: this.mode,
          updatedAt: null,
          notice: "Saved local draft could not be validated and was ignored.",
        };
      }
      return {
        profile: parsed.data.profile,
        mode: this.mode,
        updatedAt: parsed.data.updatedAt,
      };
    } catch {
      return {
        profile: null,
        mode: this.mode,
        updatedAt: null,
        notice: "Unable to access browser local storage.",
      };
    }
  }

  async saveProfile(
    profile: CandidateOnboardingProfile
  ): Promise<SavedCandidateProfile> {
    const validated = candidateOnboardingProfileSchema.parse(profile);
    const updatedAt = new Date().toISOString();

    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({ profile: validated, updatedAt })
      );
    }

    return {
      profile: validated,
      mode: this.mode,
      updatedAt,
      notice:
        "Saved locally in this browser (Local Draft Mode). Connect Supabase in Phase 2+ for cloud persistence.",
    };
  }

  async clearProfile(): Promise<void> {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
  }
}

export type BrowserSupabaseCandidateClient = ReturnType<
  typeof createBrowserSupabaseClient
>;

/**
 * Supabase-backed adapter using the public anon client only (never service-role).
 * Maps structured onboarding fields into `candidates` + `cv_parsed_data` JSONB
 * cleanly without altering Phase 1 schema migrations.
 */
export class SupabaseCandidateRepository implements CandidateProfileRepository {
  readonly mode = "supabase" as const;
  private readonly localMirror = new LocalDraftCandidateRepository();
  private readonly getClient: () => BrowserSupabaseCandidateClient;

  constructor(
    getClient: () => BrowserSupabaseCandidateClient = createBrowserSupabaseClient
  ) {
    this.getClient = getClient;
  }

  async loadProfile(): Promise<LoadedCandidateProfile> {
    const client = this.getClient();
    if (!client) {
      return this.localMirror.loadProfile();
    }

    const localSnapshot = await this.localMirror.loadProfile();
    const session = await getAuthenticatedUserFromClient(client);

    if (session.hasSessionApi && !session.userId) {
      return {
        ...localSnapshot,
        mode: "local_draft",
        notice:
          localSnapshot.notice ??
          "Sign in to sync your profile with Supabase PostgreSQL. Running in Local Draft Mode.",
      };
    }

    const candidateEmail = localSnapshot.profile?.email;
    if (!session.userId && !candidateEmail) {
      return localSnapshot;
    }

    const query = client
      .from("candidates")
      .select("id, cv_parsed_data, updated_at");

    const { data, error } = await (
      session.userId
        ? query.eq("user_id", session.userId)
        : query.eq("email", candidateEmail!)
    )
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return {
        ...localSnapshot,
        mode: "local_draft",
        notice: error
          ? `Supabase read failed (${error.message}); showing local browser draft.`
          : localSnapshot.notice,
      };
    }

    const parsedProfile = candidateOnboardingProfileSchema.safeParse(
      data.cv_parsed_data
    );
    if (!parsedProfile.success) {
      return localSnapshot;
    }

    await this.localMirror.saveProfile(parsedProfile.data);

    return {
      profile: parsedProfile.data,
      candidateId: data.id,
      mode: "supabase",
      updatedAt: data.updated_at,
    };
  }

  async saveProfile(
    profile: CandidateOnboardingProfile
  ): Promise<SavedCandidateProfile> {
    const validated = candidateOnboardingProfileSchema.parse(profile);
    const localSaved = await this.localMirror.saveProfile(validated);

    const client = this.getClient();
    if (!client) {
      return localSaved;
    }

    const session = await getAuthenticatedUserFromClient(client);
    if (session.hasSessionApi && !session.userId) {
      return {
        ...localSaved,
        mode: "local_draft",
        notice:
          "Saved in Local Draft Mode. Sign in to sync your profile to Supabase PostgreSQL.",
      };
    }

    const degreeSummary = [
      validated.education.degree,
      validated.education.fieldOfStudy,
      validated.education.institution,
    ]
      .filter((part) => part.trim().length > 0)
      .join(" · ");

    const payload = {
      ...(session.userId ? { user_id: session.userId } : {}),
      full_name: validated.fullName,
      email: validated.email,
      location: validated.preferredLocations[0] ?? null,
      current_role_or_degree: degreeSummary || null,
      skills: validated.skills,
      preferred_roles: validated.preferredRoles,
      preferred_industries: validated.preferredIndustries,
      preferred_stages: validated.preferredStages,
      cv_filename: validated.cv.filename,
      cv_raw_text: validated.cv.rawText || null,
      cv_parsed_data: validated as unknown as Json,
    };

    const existingQuery = client.from("candidates").select("id");
    const { data: existing, error: existingError } = await (
      session.userId
        ? existingQuery.eq("user_id", session.userId)
        : existingQuery.eq("email", validated.email)
    )
      .limit(1)
      .maybeSingle();

    if (existingError) {
      return {
        ...localSaved,
        mode: "local_draft",
        notice: `Supabase sync failed (${existingError.message}). Changes are saved in Local Draft Mode only.`,
      };
    }

    const result = existing
      ? await client
          .from("candidates")
          .update(payload)
          .eq("id", existing.id)
          .select("id, updated_at")
          .single()
      : await client
          .from("candidates")
          .insert(payload)
          .select("id, updated_at")
          .single();

    if (result.error || !result.data) {
      return {
        ...localSaved,
        mode: "local_draft",
        notice: `Supabase sync failed (${result.error?.message ?? "no row returned"}). Changes are saved in Local Draft Mode only.`,
      };
    }

    return {
      profile: validated,
      candidateId: result.data.id,
      mode: "supabase",
      updatedAt: result.data.updated_at,
      notice: "Profile saved to Supabase PostgreSQL.",
    };
  }

  async clearProfile(): Promise<void> {
    await this.localMirror.clearProfile();
  }
}

export function getCandidateProfileRepository(): CandidateProfileRepository {
  if (isSupabaseConfigured()) {
    return new SupabaseCandidateRepository();
  }
  return new LocalDraftCandidateRepository();
}
