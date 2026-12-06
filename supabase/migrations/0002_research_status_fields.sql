-- Phase 3: Additive research status tracking for startups and founders.
-- Preserves 0001_initial_schema.sql cleanly.

alter table public.startups
  add column if not exists research_status text not null default 'partial'
    check (research_status in ('corroborated', 'primary_sourced', 'partial', 'unverified'));

alter table public.founders
  add column if not exists research_status text not null default 'partial'
    check (research_status in ('corroborated', 'primary_sourced', 'partial', 'unverified'));
