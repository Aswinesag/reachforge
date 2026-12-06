-- ReachForge Phase 6: Additive metadata columns on outreach_drafts
-- Preserves all Phase 1–5 tables, constraints, and existing rows.

alter table public.outreach_drafts
  add column if not exists tone text
    check (tone is null or tone in ('professional', 'concise', 'conversational')),
  add column if not exists evidence_references jsonb not null default '[]'::jsonb,
  add column if not exists generation_provider text
    check (generation_provider is null or generation_provider in ('ollama', 'openai_compatible')),
  add column if not exists model_identifier text,
  add column if not exists generated_at timestamptz;
