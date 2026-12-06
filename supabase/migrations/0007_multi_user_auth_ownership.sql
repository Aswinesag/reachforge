-- ReachForge: Multi-user Supabase Auth ownership & owner-scoped RLS policies.
-- Preserves 0001–0006 cleanly while granting least-privilege role access and
-- binding candidate-owned tables to auth.uid() via user_id.

-- 1. Schema & table role privileges (explicitly required on newer Supabase projects)
grant usage on schema public to anon, authenticated;

-- Public catalog tables: read-only for anon and authenticated (filtered by 0006 RLS)
grant select on public.startups, public.founders, public.founder_emails, public.source_evidence
  to anon, authenticated;

-- Private candidate-owned tables: authenticated role only (never anon)
revoke all on public.candidates, public.founder_matches, public.outreach_drafts, public.outreach_events
  from anon;
grant select, insert, update, delete
  on public.candidates, public.founder_matches, public.outreach_drafts, public.outreach_events
  to authenticated;

-- 2. Add auth.users ownership columns (`user_id`) with default auth.uid()
alter table public.candidates
  add column if not exists user_id uuid references auth.users (id) on delete cascade default auth.uid();

create unique index if not exists idx_candidates_user_id_unique
  on public.candidates (user_id)
  where user_id is not null;

alter table public.founder_matches
  add column if not exists user_id uuid references auth.users (id) on delete cascade default auth.uid();

create index if not exists idx_founder_matches_user_id
  on public.founder_matches (user_id);

alter table public.outreach_drafts
  add column if not exists user_id uuid references auth.users (id) on delete cascade default auth.uid();

create index if not exists idx_outreach_drafts_user_id
  on public.outreach_drafts (user_id, updated_at desc);

alter table public.outreach_events
  add column if not exists user_id uuid references auth.users (id) on delete cascade default auth.uid();

create index if not exists idx_outreach_events_user_id
  on public.outreach_events (user_id, occurred_at desc);

-- 3. Owner-scoped RLS policies for authenticated users (zero anon policies)
drop policy if exists "Users manage own candidate profile" on public.candidates;
create policy "Users manage own candidate profile"
  on public.candidates
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own founder matches" on public.founder_matches;
create policy "Users manage own founder matches"
  on public.founder_matches
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own outreach drafts" on public.outreach_drafts;
create policy "Users manage own outreach drafts"
  on public.outreach_drafts
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own outreach events" on public.outreach_events;
create policy "Users manage own outreach events"
  on public.outreach_events
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
