# ReachForge — Phase 7: Controlled Test Sending & Outreach Activity Tracking Methodology

## 1. SMTP architecture

ReachForge routes all controlled test dispatches through a server-only `SmtpTransportAdapter` interface implemented by `NodemailerSmtpAdapter` (`src/services/outreach/smtp-adapter.ts`):

- Powered by **Nodemailer** inside Next.js API routes only (`src/app/api/outreach/test-send/route.ts`).
- Transport configuration and optional SMTP credentials are never imported by client components or serialized in API responses.
- Applies bounded socket/connection/greeting timeouts (`SMTP_TIMEOUT_MS`, default `10000` ms) plus an outer `Promise.race` timeout guard with timer cleanup.
- Error mapping (`sanitizeSmtpErrorMessage`) strips embedded credentials, usernames, passwords, and socket auth tokens before recording failure events or returning HTTP diagnostics.

---

## 2. Mailpit setup and local testing instructions

[Mailpit](https://mailpit.axllent.org/) is the recommended local SMTP sink for ReachForge Phase 7 testing because it accepts standard SMTP messages without forwarding anything to external mail servers and exposes a local web inbox.

1. Run Mailpit locally (Docker example):
   ```bash
   docker run --rm -p 1025:1025 -p 8025:8025 axllent/mailpit
   ```
   (Or run the native `mailpit` binary listening on SMTP `127.0.0.1:1025` and HTTP `127.0.0.1:8025`.)
2. Configure `.env.local`:
   ```env
   REACHFORGE_TEST_RECIPIENT_EMAIL=your.test.address@example.com
   SMTP_HOST=127.0.0.1
   SMTP_PORT=1025
   SMTP_SECURE=false
   SMTP_USER=
   SMTP_PASSWORD=
   SMTP_FROM_EMAIL=noreply@reachforge.local
   SMTP_FROM_NAME=ReachForge Test Dispatch
   SMTP_TIMEOUT_MS=10000
   ```
3. Restart `npm run dev`, open `/emails`, compose or select a saved draft, click **Send test email to me**, confirm the displayed `REACHFORGE_TEST_RECIPIENT_EMAIL`, and inspect the captured message in the Mailpit web UI at **`http://localhost:8025`**.

---

## 3. Required environment variables

All test-dispatch variables live strictly inside `serverEnvSchema` (`src/lib/env.ts`) and are validated in `validateSmtpAndRecipientEnv`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `REACHFORGE_TEST_RECIPIENT_EMAIL` | Yes | Server-enforced candidate-owned email address; only valid target allowed for test sends |
| `SMTP_HOST` | Yes | SMTP server hostname (e.g., `127.0.0.1` for Mailpit) |
| `SMTP_PORT` | Yes | SMTP TCP port (`1–65535`, e.g., `1025` or `587`) |
| `SMTP_FROM_EMAIL` | Yes | Sender address used by the SMTP envelope |
| `SMTP_FROM_NAME` | Optional | Display name (`ReachForge Test Dispatch` default) |
| `SMTP_SECURE` | Optional | TLS mode (`true` / `false`) |
| `SMTP_USER` / `SMTP_PASSWORD` | Optional together | SMTP auth credentials (both omitted for local Mailpit; if one is set, both are required) |
| `SMTP_TIMEOUT_MS` | Optional | Connection/send timeout (`1000–60000` ms, default `10000`) |

---

## 4. Test-recipient enforcement

`resolveSafeTestRecipient` (`src/services/outreach/smtp-adapter.ts`) enforces strict server-side recipient safety prior to SMTP execution:

1. Rejects missing `REACHFORGE_TEST_RECIPIENT_EMAIL` (`TEST_RECIPIENT_MISSING`, HTTP `503`).
2. Rejects syntactically invalid `REACHFORGE_TEST_RECIPIENT_EMAIL` (`TEST_RECIPIENT_INVALID`, HTTP `503`).
3. Rejects any browser-supplied `requestedRecipient` differing from `REACHFORGE_TEST_RECIPIENT_EMAIL` (`RECIPIENT_MISMATCH`, HTTP `403`).
4. Rejects dispatch if `REACHFORGE_TEST_RECIPIENT_EMAIL` matches any researched `FounderEmail` address for that founder (`FOUNDER_RECIPIENT_FORBIDDEN`, HTTP `403`).
5. Never inspects `founderEmailId` or catalog founder emails to populate the SMTP `to` field.

---

## 5. Dispatch lifecycle

1. **Client:** Requires a saved draft with zero unsaved edits, displays `REACHFORGE_TEST_RECIPIENT_EMAIL`, and requires explicit confirmation via an inline confirmation panel before calling `POST /api/outreach/test-send`.
2. **Rate limiting:** Enforces a sliding window of **5 test-send attempts per 15 minutes** per caller (`429 RATE_LIMITED`).
3. **Validation & resolution:** Validates request payload with Zod (`confirmed: true`), resolves `founder` and catalog founder emails authoritatively, and resolves the saved draft from Supabase (when active) or validated `draftSnapshot` (Local Draft Mode).
4. **Recipient & SMTP checks:** Enforces `resolveSafeTestRecipient` and verifies `NodemailerSmtpAdapter.isConfigured()`.
5. **Audit pre-log & single dispatch:** Builds `test_send_requested` (`status: "pending"`), calls `smtpAdapter.sendMail(...)` **once**, and builds `test_send_accepted` (`status: "accepted"`, `smtpMessageId`) or `test_send_failed` (`status: "failed"`, sanitized `errorCode` and `errorMessage`).

---

## 6. Activity event model

Reuses existing `public.outreach_events` extended additively in `supabase/migrations/0005_outreach_activity_events.sql` (`OutreachEvent` in `src/types/domain.ts`):

- **Tracked Phase 7 event types:** `draft_created`, `draft_updated`, `test_send_requested`, `test_send_accepted`, `test_send_failed`.
- **Non-sensitive fields only:** `id`, `draftId`, `candidateId`, `founderId`, `eventType`, `status`, `recipientEmail`, `isTestSend`, `provider`, `smtpMessageId`, `errorCode`, `errorMessage`, `metadata`, `occurredAt`.
- **Sensitive content excluded:** Draft email `body` text, SMTP passwords, tokens, and full env snapshots are explicitly stripped (`sanitizeEventMetadata`) and never stored in activity events.
- **Honest legacy timelines:** Pre-existing drafts without recorded events show an empty timeline (*"No earlier activity recorded for this draft"*) rather than fabricated history.

---

## 7. Failure handling

- **No silent fake sends:** Missing/unconfigured SMTP or unreachable Mailpit returns HTTP `503`/`502`/`504` with sanitized diagnostics and records `test_send_failed`.
- **No duplicate retry on partial failure:** If SMTP accepts the test message (`test_send_accepted`) and subsequent database/event persistence fails, `executeControlledTestSend` **does not retry `sendMail`**; it returns `accepted: true` together with a `persistenceWarning` and the generated event payloads so no duplicate email is ever dispatched.
- **No delivery overstatement:** Accepted responses explicitly state *"SMTP server accepted the test message (acceptance indicates server handoff, not confirmed inbox delivery)."*

---

## 8. Security restrictions

- No endpoint or UI button dispatches mail to founder emails.
- No bulk sending, campaign orchestration, scheduled jobs, automatic follow-ups, open/click pixels, or OAuth inbox connections exist.
- Rate limited to 5 requests per 15 minutes per caller.
- Public `GET /api/outreach/test-send` exposes only `configured`, `recipientConfigured`, `testRecipientEmail` (when configured and valid), sanitized error labels, `isLocalSmtp`, and the Mailpit localhost URL—never credentials or host internals.

---

## 9. Local versus Supabase persistence

- **Local Draft Mode:** `LocalDraftOutreachEventRepository` persists validated `OutreachEvent[]` in `window.localStorage` under versioned key `reachforge.outreach_events.v1`, keeping full offline support without Supabase.
- **Supabase Mode:** `SupabaseOutreachEventRepository` reads/writes `public.outreach_events` using the public anon client (`SupabaseDraftRepository` + server admin route client when configured). If migration `0005_outreach_activity_events.sql` has not been applied or RLS blocks writes, the repository falls back honestly to Local Draft Mode and emits a clear notice rather than falsely claiming Supabase persistence succeeded.

---

## 10. Known limitations

- **SMTP acceptance != inbox delivery:** Local Mailpit or external SMTP acceptance only proves the SMTP server accepted the envelope for queuing; real-world inbox placement depends on SPF/DKIM/DMARC, recipient mail filters, and domain reputation outside ReachForge's Phase 7 scope.
- **Migration status:** `0005_outreach_activity_events.sql` must be applied to any live Supabase project before PostgreSQL stores Phase 7 event columns (`status`, `provider`, `smtp_message_id`, `error_code`, `error_message`, `metadata`).
- **In-memory rate limiting:** Next.js route-level sliding-window state resets across cold serverless invocations.

---

## 11. Cost analysis

- **Mailpit (local development):** **`$0/month`**.
- **Nodemailer library (MIT/OSS):** **`$0/month`**.
- **Local Draft Mode / Supabase Free Tier:** **`$0/month`** (small text/JSONB event rows).
