-- ReachForge Phase 7: Additive activity event columns & constraints on outreach_events
-- Preserves all Phase 1–6 tables, constraints, and existing rows.

alter table public.outreach_events
  add column if not exists status text not null default 'recorded'
    check (status in ('recorded', 'pending', 'accepted', 'failed')),
  add column if not exists provider text,
  add column if not exists smtp_message_id text,
  add column if not exists error_code text,
  add column if not exists error_message text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.outreach_events
  drop constraint if exists outreach_events_event_type_check;

alter table public.outreach_events
  add constraint outreach_events_event_type_check check (
    event_type in (
      'draft_created',
      'draft_updated',
      'draft_edited',
      'copied_to_clipboard',
      'test_send_requested',
      'test_send_accepted',
      'test_send_failed',
      'test_email_sent',
      'marked_sent_externally',
      'reply_logged',
      'follow_up_scheduled',
      'archived'
    )
  );

alter table public.outreach_events
  drop constraint if exists chk_test_send_flag;

alter table public.outreach_events
  add constraint chk_test_send_flag check (
    (
      event_type in (
        'test_email_sent',
        'test_send_requested',
        'test_send_accepted',
        'test_send_failed'
      )
      and is_test_send = true
      and recipient_email is not null
    )
    or (
      event_type not in (
        'test_email_sent',
        'test_send_requested',
        'test_send_accepted',
        'test_send_failed'
      )
    )
  );

create index if not exists idx_outreach_events_event_type
  on public.outreach_events (event_type, occurred_at desc);
