# ReachForge — Assignment Submission Checklist & Demo Runbook

## 1. What the Application Does

ReachForge is an evidence-first career networking and founder outreach workspace targeting **20 curated Indian startups** and **45 researched founders**. It enables candidates to build a grounded profile from a PDF CV, discover startups with full source provenance, compute explainable compatibility rankings, inspect/verify founder contact research, draft evidence-cited cold emails, and run controlled self-test email dispatches safely.

---

## 2. Implementation Status Matrix

| Capability | Status | Storage / Runtime | Notes |
| --- | --- | --- | --- |
| Candidate onboarding & PDF.js CV parsing | **Implemented** | Browser PDF.js + `localStorage` / Supabase | Editable extracted signals before applying |
| Curated Indian startup & founder catalog | **Implemented** | Validated seed JSON (`src/data/seed/`) | `20` startups, `45` founders, `97` source evidence records |
| Deterministic explainable matching engine | **Implemented** | Pure TypeScript (`matching-engine.ts`) | Weighted 100-pt rubric + evidence coverage % |
| Founder email research & DNS MX lookup | **Implemented** | Server `node:dns/promises` (`POST /api/emails/validate`) | `18/45` researched; strict public vs inferred separation |
| AI Email Studio (local/open-weight LLM) | **Implemented** | `POST /api/outreach/generate` (`OllamaLlmAdapter` / compatible) | Requires reachable Ollama or compatible endpoint; manual drafts always work |
| Draft persistence & unsaved-edit protection | **Implemented** | `OutreachDraftRepository` (`localStorage` / Supabase) | Tracks `local_model_assisted` vs `manual_edited` |
| Controlled self-test email dispatch | **Implemented** | Nodemailer (`POST /api/outreach/test-send`) | Requires `REACHFORGE_TEST_RECIPIENT_EMAIL` + SMTP server; blocks founder emails |
| Draft activity tracking (`OutreachEvent`) | **Implemented** | `OutreachEventRepository` (`/emails` & `/outreach`) | Non-sensitive lifecycle + test-send audit history |

---

## 3. Services Requiring Local (or External) Configuration

- **Works out-of-the-box on Vercel & localhost (zero config):** `/dashboard`, `/profile` (PDF.js extraction + Local Draft Mode), `/discover`, `/research`, `/matches`, `/emails` manual drafting & DNS MX checks, `/outreach` activity ledger.
- **Requires local Ollama (`ollama serve`) or compatible remote endpoint (`LLM_COMPAT_BASE_URL`):** AI draft generation/regeneration in Email Studio.
- **Requires local Mailpit (`localhost:1025` / `8025`) or configured SMTP relay + `REACHFORGE_TEST_RECIPIENT_EMAIL`:** Controlled self-test email sending.
- **Optional PostgreSQL cloud sync:** Requires Supabase env vars and sequential execution of migrations `0001`–`0006`.

---

## 4. What Remains Unverified Live

- **Hosted Supabase database integration:** Migrations `0001`–`0006` are authored and type-checked against `Database` types, but have **not** been applied against a live hosted Supabase project in this environment.
- **Live Mailpit SMTP smoke test:** `mailpit` and Docker Engine daemon were unavailable in the build environment; SMTP acceptance, timeout handling, credential redaction, and recipient rejection were verified via mocked Nodemailer transports in `npm run test:send`.
- **Live Vercel production deployment:** Production Next.js build (`npm run build`) and Vercel serverless compatibility checks passed locally; live deployment requires pushing to GitHub and linking in Vercel.

---

## 5. Key Design Decisions & Open-Source Tooling

- **No paid APIs required:** Uses Next.js 16, TypeScript, Tailwind CSS v4, shadcn/ui, Zod, PDF.js (`pdfjs-dist`), `node:dns/promises`, Ollama (`qwen2.5:7b-instruct`), Nodemailer, Mailpit, and Supabase PostgreSQL.
- **Honest missing-data handling:** Missing tech stacks or missing founder evidence reduce `evidenceCoveragePercentage` or fall back to startup-level personalization instead of penalizing scores or inventing LLM claims.
- **Strict safety guardrails:** `provesMailboxExistence` is hardcoded `false` for DNS MX checks; `resolveSafeTestRecipient` locks `POST /api/outreach/test-send` strictly to `REACHFORGE_TEST_RECIPIENT_EMAIL`; email bodies and credentials are stripped from `OutreachEvent` logs.

---

## 6. How to Run the Automated Test Suite

```bash
npm run validate:seed
npm run test:matching
npm run test:emails
npm run test:generation
npm run test:send
npx next typegen
npm run lint
npx tsc --noEmit
npm run build
```

---

## 7. Reviewer Demonstration Sequence

| Step | Action | Where to Run |
| --- | --- | --- |
| 1 | Open `/dashboard` and inspect workspace readiness & live counts | Deployed Vercel app or local `npm run dev` |
| 2 | Open `/profile`, upload a PDF CV, edit extracted signals, and save in Local Draft Mode | Deployed Vercel app or local |
| 3 | Browse `/discover` and `/research`, opening a startup (`/discover/niramai`) and founder (`/founders/...`) to inspect `SourceEvidence` links | Deployed Vercel app or local |
| 4 | Open `/matches` to inspect deterministic score breakdown, matched dimensions, and `evidenceCoveragePercentage` | Deployed Vercel app or local |
| 5 | Open `/emails` (**Email Research & DNS Verification** tab) to compare `public_listed` vs `pattern_inferred` vs `no_public_email_found` and run **Revalidate DNS** | Deployed Vercel app or local |
| 6 | Switch to **Email Studio** tab, select a founder, and inspect match coverage + cited catalog evidence | Deployed Vercel app or local |
| 7 | With local Ollama running (`ollama pull qwen2.5:7b-instruct && ollama serve`), click **Generate Email** (on Vercel without remote `LLM_COMPAT_BASE_URL`, verify honest unavailable banner + manual draft fallback) | **Local services required** (unless remote compatible LLM configured) |
| 8 | Switch tone (`Professional` / `Concise` / `Conversational`), edit subject/body, verify unsaved-edit warning guard, and click **Save Draft** | Deployed Vercel app or local |
| 9 | With local Mailpit running (`docker run --rm -p 1025:1025 -p 8025:8025 axllent/mailpit`) and `.env.local` configured, click **Send test email to me**, confirm `REACHFORGE_TEST_RECIPIENT_EMAIL`, and inspect captured email at `http://localhost:8025` | **Local services required** (or external SMTP relay) |
| 10 | Verify **Draft Activity Timeline** inside `/emails` and the read-only ledger at `/outreach` (`draft_created`, `draft_updated`, `test_send_requested`, `test_send_accepted`) | Deployed Vercel app or local |
