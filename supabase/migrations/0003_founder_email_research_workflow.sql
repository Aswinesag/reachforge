-- Phase 5: Additive founder email research workflow tracking and DNS status metadata.
-- Preserves 0001_initial_schema.sql and 0002_research_status_fields.sql cleanly.

alter table public.founders
  add column if not exists email_research_status text not null default 'not_researched'
    check (
      email_research_status in (
        'not_researched',
        'research_in_progress',
        'public_email_found',
        'pattern_inferred',
        'no_public_email_found',
        'needs_manual_review'
      )
    ),
  add column if not exists email_research_notes text,
  add column if not exists email_research_attempts jsonb not null default '[]'::jsonb,
  add column if not exists email_last_researched_at timestamptz;

alter table public.founder_emails
  add column if not exists syntax_valid boolean not null default true,
  add column if not exists dns_check_status text not null default 'not_checked'
    check (
      dns_check_status in ('mx_found', 'no_mx', 'dns_error', 'timeout', 'not_checked')
    );
