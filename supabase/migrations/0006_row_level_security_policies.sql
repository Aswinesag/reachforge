-- ReachForge Phase 8: Row Level Security (RLS) hardening across all core tables.
-- Protects private candidate-owned data (candidates, founder_matches, outreach_drafts,
-- outreach_events, and candidate_supplied email records) from anonymous REST exposure.
-- Server-side handlers using SUPABASE_SERVICE_ROLE_KEY bypass RLS as expected;
-- browser Local Draft Mode operates safely when anonymous cloud writes are blocked.

alter table public.candidates enable row level security;
alter table public.startups enable row level security;
alter table public.founders enable row level security;
alter table public.founder_emails enable row level security;
alter table public.source_evidence enable row level security;
alter table public.founder_matches enable row level security;
alter table public.outreach_drafts enable row level security;
alter table public.outreach_events enable row level security;

-- Public read-only access for curated startup & founder catalog tables
drop policy if exists "Public read curated startups" on public.startups;
create policy "Public read curated startups"
  on public.startups
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read curated founders" on public.founders;
create policy "Public read curated founders"
  on public.founders
  for select
  to anon, authenticated
  using (true);

-- Only publicly researched/pattern founder emails are publicly readable;
-- candidate_supplied records remain private.
drop policy if exists "Public read non-private founder emails" on public.founder_emails;
create policy "Public read non-private founder emails"
  on public.founder_emails
  for select
  to anon, authenticated
  using (discovery_method <> 'candidate_supplied');

-- Provenance evidence is readable for startups, founders, and non-private founder emails
drop policy if exists "Public read catalog source evidence" on public.source_evidence;
create policy "Public read catalog source evidence"
  on public.source_evidence
  for select
  to anon, authenticated
  using (
    entity_type in ('startup', 'founder')
    or (
      entity_type = 'founder_email'
      and exists (
        select 1
        from public.founder_emails fe
        where fe.id = founder_email_id
          and fe.discovery_method <> 'candidate_supplied'
      )
    )
  );

-- Candidate-owned tables (candidates, founder_matches, outreach_drafts, outreach_events)
-- intentionally grant NO anon policies so private profiles, matches, drafts, and
-- outreach logs cannot be read or modified via anonymous public API keys.
-- When adding multi-user Supabase Auth in production, bind policies using:
--   using (auth.uid() = user_id) with check (auth.uid() = user_id).
