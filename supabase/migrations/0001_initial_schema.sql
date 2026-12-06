-- ReachForge — Initial PostgreSQL Schema (Phase 1 Architecture)
-- Modular monolith relational model for career networking and Indian startup founder outreach.
-- Core entities:
--   1. candidates
--   2. startups
--   3. founders
--   4. founder_emails
--   5. source_evidence
--   6. founder_matches
--   7. outreach_drafts
--   8. outreach_events

create extension if not exists pgcrypto;

-- Helper trigger for automatic updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Candidate
create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  headline text,
  location text,
  current_role_or_degree text,
  years_experience numeric(4, 1) check (years_experience is null or years_experience >= 0),
  skills text[] not null default '{}',
  preferred_roles text[] not null default '{}',
  preferred_industries text[] not null default '{}',
  preferred_stages text[] not null default '{}',
  summary text,
  cv_filename text,
  cv_raw_text text,
  cv_parsed_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_candidates_email on public.candidates (lower(email));

create trigger trg_candidates_updated_at
  before update on public.candidates
  for each row execute function public.set_updated_at();

-- 2. Startup
create table if not exists public.startups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  website_url text,
  domain text,
  hq_city text,
  country text not null default 'India',
  industry text not null,
  sub_sector text,
  stage text not null default 'unknown' check (
    stage in ('pre_seed', 'seed', 'series_a', 'series_b', 'growth', 'bootstrapped', 'unknown')
  ),
  employee_band text,
  founded_year integer check (founded_year is null or (founded_year >= 1990 and founded_year <= 2100)),
  short_description text,
  tech_stack text[] not null default '{}',
  hiring_focus text[] not null default '{}',
  primary_source_url text,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_startups_domain on public.startups (lower(domain));
create index if not exists idx_startups_industry_stage on public.startups (industry, stage);
create index if not exists idx_startups_hq_city on public.startups (hq_city);

create trigger trg_startups_updated_at
  before update on public.startups
  for each row execute function public.set_updated_at();

-- 3. Founder
create table if not exists public.founders (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups (id) on delete cascade,
  full_name text not null,
  role_title text not null,
  is_primary_contact boolean not null default false,
  linkedin_url text,
  github_url text,
  x_handle text,
  personal_site_url text,
  bio_summary text,
  background_tags text[] not null default '{}',
  education_summary text,
  prior_companies text[] not null default '{}',
  last_researched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_founders_startup_id on public.founders (startup_id);

create trigger trg_founders_updated_at
  before update on public.founders
  for each row execute function public.set_updated_at();

-- 4. FounderEmail
-- A founder can have multiple email records.
-- Publicly listed addresses and pattern-inferred addresses are strictly distinguished.
-- Domain/MX validation records DNS mail-exchanger presence only; it NEVER proves mailbox existence.
create table if not exists public.founder_emails (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founders (id) on delete cascade,
  email_address text not null,
  domain text not null,
  discovery_method text not null check (
    discovery_method in ('public_listed', 'pattern_inferred', 'candidate_supplied')
  ),
  is_public boolean not null default false,
  inference_pattern text,
  verification_status text not null default 'unverified' check (
    verification_status in (
      'public_source_confirmed',
      'domain_mx_valid',
      'format_valid_only',
      'domain_mx_missing',
      'unverified'
    )
  ),
  mx_records_present boolean,
  mx_checked_at timestamptz,
  mx_hosts text[] not null default '{}',
  confidence_score smallint check (confidence_score is null or (confidence_score >= 0 and confidence_score <= 100)),
  verification_notes text,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_public_vs_inferred_consistency check (
    (discovery_method = 'public_listed' and is_public = true)
    or (discovery_method <> 'public_listed')
  )
);

create unique index if not exists idx_founder_emails_unique_per_founder
  on public.founder_emails (founder_id, lower(email_address));
create index if not exists idx_founder_emails_founder_id on public.founder_emails (founder_id);

create trigger trg_founder_emails_updated_at
  before update on public.founder_emails
  for each row execute function public.set_updated_at();

-- 5. SourceEvidence
-- A startup, founder, or founder email can have multiple provenance evidence records.
create table if not exists public.source_evidence (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('startup', 'founder', 'founder_email')),
  startup_id uuid references public.startups (id) on delete cascade,
  founder_id uuid references public.founders (id) on delete cascade,
  founder_email_id uuid references public.founder_emails (id) on delete cascade,
  source_kind text not null check (
    source_kind in (
      'company_website',
      'official_blog',
      'linkedin_public',
      'github_profile',
      'press_release',
      'investor_directory',
      'dns_mx_record',
      'public_directory',
      'candidate_provided'
    )
  ),
  source_url text,
  source_title text,
  excerpt text not null,
  confidence_note text,
  captured_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint chk_source_evidence_target check (
    (entity_type = 'startup' and startup_id is not null)
    or (entity_type = 'founder' and founder_id is not null)
    or (entity_type = 'founder_email' and founder_email_id is not null)
  )
);

create index if not exists idx_source_evidence_startup_id on public.source_evidence (startup_id);
create index if not exists idx_source_evidence_founder_id on public.source_evidence (founder_id);
create index if not exists idx_source_evidence_founder_email_id on public.source_evidence (founder_email_id);

-- 6. FounderMatch
create table if not exists public.founder_matches (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  founder_id uuid not null references public.founders (id) on delete cascade,
  startup_id uuid not null references public.startups (id) on delete cascade,
  overall_score numeric(5, 2) not null check (overall_score >= 0 and overall_score <= 100),
  skill_overlap_score numeric(5, 2) not null default 0 check (skill_overlap_score >= 0 and skill_overlap_score <= 100),
  domain_alignment_score numeric(5, 2) not null default 0 check (domain_alignment_score >= 0 and domain_alignment_score <= 100),
  stage_preference_score numeric(5, 2) not null default 0 check (stage_preference_score >= 0 and stage_preference_score <= 100),
  role_relevance_score numeric(5, 2) not null default 0 check (role_relevance_score >= 0 and role_relevance_score <= 100),
  matched_skills text[] not null default '{}',
  relevance_reasons jsonb not null default '[]'::jsonb,
  match_status text not null default 'active' check (match_status in ('active', 'shortlisted', 'dismissed')),
  computed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (candidate_id, founder_id)
);

create index if not exists idx_founder_matches_candidate_score
  on public.founder_matches (candidate_id, overall_score desc);

create trigger trg_founder_matches_updated_at
  before update on public.founder_matches
  for each row execute function public.set_updated_at();

-- 7. OutreachDraft
create table if not exists public.outreach_drafts (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  founder_id uuid not null references public.founders (id) on delete cascade,
  founder_email_id uuid references public.founder_emails (id) on delete set null,
  match_id uuid references public.founder_matches (id) on delete set null,
  subject text not null,
  body text not null,
  generation_mode text not null default 'deterministic_template' check (
    generation_mode in ('deterministic_template', 'manual_edited', 'local_model_assisted')
  ),
  personalization_signals jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'ready', 'test_sent', 'archived')),
  last_edited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outreach_drafts_candidate_id on public.outreach_drafts (candidate_id);
create index if not exists idx_outreach_drafts_founder_id on public.outreach_drafts (founder_id);

create trigger trg_outreach_drafts_updated_at
  before update on public.outreach_drafts
  for each row execute function public.set_updated_at();

-- 8. OutreachEvent
-- Safety rule: ReachForge never sends emails to real founders.
-- Any test email dispatch must have is_test_send = true and recipient_email equal to the candidate's own email.
create table if not exists public.outreach_events (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.outreach_drafts (id) on delete cascade,
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  founder_id uuid not null references public.founders (id) on delete cascade,
  event_type text not null check (
    event_type in (
      'draft_created',
      'draft_edited',
      'copied_to_clipboard',
      'test_email_sent',
      'marked_sent_externally',
      'reply_logged',
      'follow_up_scheduled',
      'archived'
    )
  ),
  recipient_email text,
  is_test_send boolean not null default false,
  notes text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint chk_test_send_flag check (
    (event_type = 'test_email_sent' and is_test_send = true and recipient_email is not null)
    or (event_type <> 'test_email_sent')
  )
);

create index if not exists idx_outreach_events_draft_id on public.outreach_events (draft_id, occurred_at desc);
create index if not exists idx_outreach_events_candidate_id on public.outreach_events (candidate_id, occurred_at desc);
