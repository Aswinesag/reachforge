export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type StartupStage =
  | "pre_seed"
  | "seed"
  | "series_a"
  | "series_b"
  | "growth"
  | "bootstrapped"
  | "unknown";

export type ResearchStatus =
  | "corroborated"
  | "primary_sourced"
  | "partial"
  | "unverified";

export type FounderEmailResearchStatus =
  | "not_researched"
  | "research_in_progress"
  | "public_email_found"
  | "pattern_inferred"
  | "no_public_email_found"
  | "needs_manual_review";

export type DnsCheckStatus =
  | "mx_found"
  | "no_mx"
  | "dns_error"
  | "timeout"
  | "not_checked";

export type EmailDiscoveryMethod =
  | "public_listed"
  | "pattern_inferred"
  | "candidate_supplied";

export type EmailVerificationStatus =
  | "public_source_confirmed"
  | "domain_mx_valid"
  | "format_valid_only"
  | "domain_mx_missing"
  | "unverified";

export type SourceEntityType = "startup" | "founder" | "founder_email";

export type SourceKind =
  | "company_website"
  | "official_blog"
  | "linkedin_public"
  | "github_profile"
  | "press_release"
  | "investor_directory"
  | "dns_mx_record"
  | "public_directory"
  | "candidate_provided";

export type MatchStatus = "active" | "shortlisted" | "dismissed";

export type DraftGenerationMode =
  | "deterministic_template"
  | "manual_edited"
  | "local_model_assisted";

export type EmailTone = "professional" | "concise" | "conversational";

export type LlmProviderId = "ollama" | "openai_compatible";

export type OutreachDraftStatus = "draft" | "ready" | "test_sent" | "archived";

export type OutreachEventType =
  | "draft_created"
  | "draft_updated"
  | "draft_edited"
  | "copied_to_clipboard"
  | "test_send_requested"
  | "test_send_accepted"
  | "test_send_failed"
  | "test_email_sent"
  | "marked_sent_externally"
  | "reply_logged"
  | "follow_up_scheduled"
  | "archived";

export type OutreachEventStatus =
  | "recorded"
  | "pending"
  | "accepted"
  | "failed";

export interface Database {
  public: {
    Tables: {
      candidates: {
        Row: {
          id: string;
          user_id: string | null;
          full_name: string;
          email: string;
          headline: string | null;
          location: string | null;
          current_role_or_degree: string | null;
          years_experience: number | null;
          skills: string[];
          preferred_roles: string[];
          preferred_industries: string[];
          preferred_stages: string[];
          summary: string | null;
          cv_filename: string | null;
          cv_raw_text: string | null;
          cv_parsed_data: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          full_name: string;
          email: string;
          headline?: string | null;
          location?: string | null;
          current_role_or_degree?: string | null;
          years_experience?: number | null;
          skills?: string[];
          preferred_roles?: string[];
          preferred_industries?: string[];
          preferred_stages?: string[];
          summary?: string | null;
          cv_filename?: string | null;
          cv_raw_text?: string | null;
          cv_parsed_data?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          full_name?: string;
          email?: string;
          headline?: string | null;
          location?: string | null;
          current_role_or_degree?: string | null;
          years_experience?: number | null;
          skills?: string[];
          preferred_roles?: string[];
          preferred_industries?: string[];
          preferred_stages?: string[];
          summary?: string | null;
          cv_filename?: string | null;
          cv_raw_text?: string | null;
          cv_parsed_data?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      startups: {
        Row: {
          id: string;
          name: string;
          slug: string;
          website_url: string | null;
          domain: string | null;
          hq_city: string | null;
          country: string;
          industry: string;
          sub_sector: string | null;
          stage: StartupStage;
          employee_band: string | null;
          founded_year: number | null;
          short_description: string | null;
          tech_stack: string[];
          hiring_focus: string[];
          primary_source_url: string | null;
          last_verified_at: string | null;
          research_status: ResearchStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          website_url?: string | null;
          domain?: string | null;
          hq_city?: string | null;
          country?: string;
          industry: string;
          sub_sector?: string | null;
          stage?: StartupStage;
          employee_band?: string | null;
          founded_year?: number | null;
          short_description?: string | null;
          tech_stack?: string[];
          hiring_focus?: string[];
          primary_source_url?: string | null;
          last_verified_at?: string | null;
          research_status?: ResearchStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          website_url?: string | null;
          domain?: string | null;
          hq_city?: string | null;
          country?: string;
          industry?: string;
          sub_sector?: string | null;
          stage?: StartupStage;
          employee_band?: string | null;
          founded_year?: number | null;
          short_description?: string | null;
          tech_stack?: string[];
          hiring_focus?: string[];
          primary_source_url?: string | null;
          last_verified_at?: string | null;
          research_status?: ResearchStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      founders: {
        Row: {
          id: string;
          startup_id: string;
          full_name: string;
          role_title: string;
          is_primary_contact: boolean;
          linkedin_url: string | null;
          github_url: string | null;
          x_handle: string | null;
          personal_site_url: string | null;
          bio_summary: string | null;
          background_tags: string[];
          education_summary: string | null;
          prior_companies: string[];
          last_researched_at: string | null;
          research_status: ResearchStatus;
          email_research_status: FounderEmailResearchStatus;
          email_research_notes: string | null;
          email_research_attempts: Json;
          email_last_researched_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          startup_id: string;
          full_name: string;
          role_title: string;
          is_primary_contact?: boolean;
          linkedin_url?: string | null;
          github_url?: string | null;
          x_handle?: string | null;
          personal_site_url?: string | null;
          bio_summary?: string | null;
          background_tags?: string[];
          education_summary?: string | null;
          prior_companies?: string[];
          last_researched_at?: string | null;
          research_status?: ResearchStatus;
          email_research_status?: FounderEmailResearchStatus;
          email_research_notes?: string | null;
          email_research_attempts?: Json;
          email_last_researched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          startup_id?: string;
          full_name?: string;
          role_title?: string;
          is_primary_contact?: boolean;
          linkedin_url?: string | null;
          github_url?: string | null;
          x_handle?: string | null;
          personal_site_url?: string | null;
          bio_summary?: string | null;
          background_tags?: string[];
          education_summary?: string | null;
          prior_companies?: string[];
          last_researched_at?: string | null;
          research_status?: ResearchStatus;
          email_research_status?: FounderEmailResearchStatus;
          email_research_notes?: string | null;
          email_research_attempts?: Json;
          email_last_researched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founders_startup_id_fkey";
            columns: ["startup_id"];
            isOneToOne: false;
            referencedRelation: "startups";
            referencedColumns: ["id"];
          },
        ];
      };
      founder_emails: {
        Row: {
          id: string;
          founder_id: string;
          email_address: string;
          domain: string;
          discovery_method: EmailDiscoveryMethod;
          is_public: boolean;
          inference_pattern: string | null;
          verification_status: EmailVerificationStatus;
          mx_records_present: boolean | null;
          mx_checked_at: string | null;
          mx_hosts: string[];
          syntax_valid: boolean;
          dns_check_status: DnsCheckStatus;
          confidence_score: number | null;
          verification_notes: string | null;
          last_verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          founder_id: string;
          email_address: string;
          domain: string;
          discovery_method: EmailDiscoveryMethod;
          is_public?: boolean;
          inference_pattern?: string | null;
          verification_status?: EmailVerificationStatus;
          mx_records_present?: boolean | null;
          mx_checked_at?: string | null;
          mx_hosts?: string[];
          syntax_valid?: boolean;
          dns_check_status?: DnsCheckStatus;
          confidence_score?: number | null;
          verification_notes?: string | null;
          last_verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          founder_id?: string;
          email_address?: string;
          domain?: string;
          discovery_method?: EmailDiscoveryMethod;
          is_public?: boolean;
          inference_pattern?: string | null;
          verification_status?: EmailVerificationStatus;
          mx_records_present?: boolean | null;
          mx_checked_at?: string | null;
          mx_hosts?: string[];
          syntax_valid?: boolean;
          dns_check_status?: DnsCheckStatus;
          confidence_score?: number | null;
          verification_notes?: string | null;
          last_verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founder_emails_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
        ];
      };
      source_evidence: {
        Row: {
          id: string;
          entity_type: SourceEntityType;
          startup_id: string | null;
          founder_id: string | null;
          founder_email_id: string | null;
          source_kind: SourceKind;
          source_url: string | null;
          source_title: string | null;
          excerpt: string;
          confidence_note: string | null;
          captured_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          entity_type: SourceEntityType;
          startup_id?: string | null;
          founder_id?: string | null;
          founder_email_id?: string | null;
          source_kind: SourceKind;
          source_url?: string | null;
          source_title?: string | null;
          excerpt: string;
          confidence_note?: string | null;
          captured_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          entity_type?: SourceEntityType;
          startup_id?: string | null;
          founder_id?: string | null;
          founder_email_id?: string | null;
          source_kind?: SourceKind;
          source_url?: string | null;
          source_title?: string | null;
          excerpt?: string;
          confidence_note?: string | null;
          captured_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "source_evidence_startup_id_fkey";
            columns: ["startup_id"];
            isOneToOne: false;
            referencedRelation: "startups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "source_evidence_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "source_evidence_founder_email_id_fkey";
            columns: ["founder_email_id"];
            isOneToOne: false;
            referencedRelation: "founder_emails";
            referencedColumns: ["id"];
          },
        ];
      };
      founder_matches: {
        Row: {
          id: string;
          user_id: string | null;
          candidate_id: string;
          founder_id: string;
          startup_id: string;
          overall_score: number;
          skill_overlap_score: number;
          domain_alignment_score: number;
          stage_preference_score: number;
          role_relevance_score: number;
          matched_skills: string[];
          relevance_reasons: Json;
          match_status: MatchStatus;
          computed_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          candidate_id: string;
          founder_id: string;
          startup_id: string;
          overall_score: number;
          skill_overlap_score?: number;
          domain_alignment_score?: number;
          stage_preference_score?: number;
          role_relevance_score?: number;
          matched_skills?: string[];
          relevance_reasons?: Json;
          match_status?: MatchStatus;
          computed_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          candidate_id?: string;
          founder_id?: string;
          startup_id?: string;
          overall_score?: number;
          skill_overlap_score?: number;
          domain_alignment_score?: number;
          stage_preference_score?: number;
          role_relevance_score?: number;
          matched_skills?: string[];
          relevance_reasons?: Json;
          match_status?: MatchStatus;
          computed_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founder_matches_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "candidates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "founder_matches_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "founder_matches_startup_id_fkey";
            columns: ["startup_id"];
            isOneToOne: false;
            referencedRelation: "startups";
            referencedColumns: ["id"];
          },
        ];
      };
      outreach_drafts: {
        Row: {
          id: string;
          user_id: string | null;
          candidate_id: string;
          founder_id: string;
          founder_email_id: string | null;
          match_id: string | null;
          subject: string;
          body: string;
          generation_mode: DraftGenerationMode;
          personalization_signals: Json;
          tone: EmailTone | null;
          evidence_references: Json;
          generation_provider: LlmProviderId | null;
          model_identifier: string | null;
          generated_at: string | null;
          status: OutreachDraftStatus;
          last_edited_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          candidate_id: string;
          founder_id: string;
          founder_email_id?: string | null;
          match_id?: string | null;
          subject: string;
          body: string;
          generation_mode?: DraftGenerationMode;
          personalization_signals?: Json;
          tone?: EmailTone | null;
          evidence_references?: Json;
          generation_provider?: LlmProviderId | null;
          model_identifier?: string | null;
          generated_at?: string | null;
          status?: OutreachDraftStatus;
          last_edited_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          candidate_id?: string;
          founder_id?: string;
          founder_email_id?: string | null;
          match_id?: string | null;
          subject?: string;
          body?: string;
          generation_mode?: DraftGenerationMode;
          personalization_signals?: Json;
          tone?: EmailTone | null;
          evidence_references?: Json;
          generation_provider?: LlmProviderId | null;
          model_identifier?: string | null;
          generated_at?: string | null;
          status?: OutreachDraftStatus;
          last_edited_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "outreach_drafts_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "candidates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outreach_drafts_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outreach_drafts_founder_email_id_fkey";
            columns: ["founder_email_id"];
            isOneToOne: false;
            referencedRelation: "founder_emails";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outreach_drafts_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "founder_matches";
            referencedColumns: ["id"];
          },
        ];
      };
      outreach_events: {
        Row: {
          id: string;
          user_id: string | null;
          draft_id: string;
          candidate_id: string;
          founder_id: string;
          event_type: OutreachEventType;
          status: OutreachEventStatus;
          recipient_email: string | null;
          is_test_send: boolean;
          provider: string | null;
          smtp_message_id: string | null;
          error_code: string | null;
          error_message: string | null;
          metadata: Json;
          notes: string | null;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          draft_id: string;
          candidate_id: string;
          founder_id: string;
          event_type: OutreachEventType;
          status?: OutreachEventStatus;
          recipient_email?: string | null;
          is_test_send?: boolean;
          provider?: string | null;
          smtp_message_id?: string | null;
          error_code?: string | null;
          error_message?: string | null;
          metadata?: Json;
          notes?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          draft_id?: string;
          candidate_id?: string;
          founder_id?: string;
          event_type?: OutreachEventType;
          status?: OutreachEventStatus;
          recipient_email?: string | null;
          is_test_send?: boolean;
          provider?: string | null;
          smtp_message_id?: string | null;
          error_code?: string | null;
          error_message?: string | null;
          metadata?: Json;
          notes?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "outreach_events_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "outreach_drafts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outreach_events_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "candidates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outreach_events_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
}
