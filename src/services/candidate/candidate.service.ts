import type { Candidate, CandidateParsedCv } from "@/types";

export interface UpsertCandidateInput {
  fullName: string;
  email: string;
  headline?: string | null;
  location?: string | null;
  currentRoleOrDegree?: string | null;
  yearsExperience?: number | null;
  skills: string[];
  preferredRoles: string[];
  preferredIndustries: string[];
  preferredStages: Candidate["preferredStages"];
  summary?: string | null;
  cvFilename?: string | null;
  cvRawText?: string | null;
  cvParsedData?: CandidateParsedCv;
}

export interface CandidateService {
  getActiveCandidate(candidateId: string): Promise<Candidate | null>;
  upsertCandidate(input: UpsertCandidateInput): Promise<Candidate>;
}

export {
  getCandidateProfileRepository,
  LocalDraftCandidateRepository,
  SupabaseCandidateRepository,
  type CandidateProfileRepository,
  type LoadedCandidateProfile,
  type PersistenceMode,
  type SavedCandidateProfile,
} from "./candidate-repository";
export {
  calculateProfileCompletion,
  type ProfileCompletionReport,
  type ProfileSectionCompletion,
  type ProfileSectionId,
  type SectionStatus,
} from "./profile-completion";
