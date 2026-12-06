# ReachForge

**ReachForge** is a career-networking and founder-outreach platform built for students, aspiring engineers, and job seekers exploring roles and internships at **Indian startups**.

ReachForge is **not** a bulk cold-email marketing tool. Every workflow enforces evidence-grounded research, transparent compatibility scoring, strict separation between publicly listed and pattern-inferred email addresses, local/open-weight AI drafting with explicit source citations, and server-restricted test dispatch exclusively to the candidate's own configured test address.

---

## Table of Contents

1. [Project Overview & Problem Statement](#1-project-overview--problem-statement)
2. [Core Features](#2-core-features)
3. [Technology Stack](#3-technology-stack)
4. [Architecture & Module Boundaries](#4-architecture--module-boundaries)
5. [Local Installation Instructions](#5-local-installation-instructions)
6. [Environment Configuration](#6-environment-configuration)
7. [Database & Supabase Migration Guide](#7-database--supabase-migration-guide)
8. [Local Ollama Setup & Model Requirements](#8-local-ollama-setup--model-requirements)
9. [Mailpit Setup & Controlled Test-Email Workflow](#9-mailpit-setup--controlled-test-email-workflow)
10. [Seed Data & Curated Research Methodology](#10-seed-data--curated-research-methodology)
11. [Matching Algorithm & Scoring Explanation](#11-matching-algorithm--scoring-explanation)
12. [AI Prompt Grounding & Anti-Hallucination Safeguards](#12-ai-prompt-grounding--anti-hallucination-safeguards)
13. [Test Commands & Verification](#13-test-commands--verification)
14. [Vercel Deployment Instructions](#14-vercel-deployment-instructions)
15. [Known Limitations](#15-known-limitations)
16. [Cost Analysis](#16-cost-analysis)
17. [Security & Privacy Considerations](#17-security--privacy-considerations)

---

## 1. Project Overview & Problem Statement

Cold outreach to Indian startup founders often fails because candidates rely on generic templates, unverified email guesses, or fabricated personalization claims. Conversely, paid SaaS outreach platforms bundle opaque LLM pipelines, automated bulk sequences, and scraped contact databases.

ReachForge solves this with a transparent, provenance-first workflow:
- Extracts candidate background conservatively from PDF CVs without inventing skills.
- Indexes **20 curated Indian startups** and **45 founders** backed by **97 `SourceEvidence` provenance records**.
- Ranks founders deterministically on explainable dimensions without black-box scoring.
- Tracks founder email research honestly across `public_listed`, `pattern_inferred`, and negative outcomes (`no_public_email_found`, `needs_manual_review`).
- Generates evidence-grounded drafts via local/open-weight LLMs (or manual authoring when offline) and tracks controlled self-test sends via Mailpit/SMTP.

---

## 2. Core Features

- **Candidate Onboarding & PDF Extraction (`/profile`):** Multi-section profile editor with browser-side PDF.js (`pdfjs-dist`) text extraction, editable signal review before applying, and transparent profile completion scoring.
- **Startup & Founder Discovery (`/discover`, `/discover/[slug]`, `/research`, `/founders/[id]`):** Filterable catalog by industry, stage, HQ city, and research corroboration status with source citations.
- **Explainable Founder Matching (`/matches`):** Deterministic 100-point weighted scorer (`matching-config.ts`) that distinguishes genuine mismatches from missing data and reports `evidenceCoveragePercentage`.
- **Founder Email Research & Verification (`/emails` -> Research tab):** Provenance-tracked contact research workflow with syntax validation and server-side DNS MX lookup (`POST /api/emails/validate`).
- **AI Email Studio (`/emails` -> Studio tab):** Grounded cold-email drafting via server-side Ollama or compatible open-weight runtimes, plus manual draft creation, editing, tone selection (`professional`, `concise`, `conversational`), unsaved-edit protection, and cited evidence inspection.
- **Controlled Self-Test Sending & Activity Log (`/emails` & `/outreach`):** Server-enforced single-recipient test dispatch (`POST /api/outreach/test-send`) strictly to `REACHFORGE_TEST_RECIPIENT_EMAIL`, paired with non-sensitive `OutreachEvent` timelines (`draft_created`, `draft_updated`, `test_send_requested`, `test_send_accepted`, `test_send_failed`).

---

## 3. Technology Stack

- **Framework:** Next.js 16.5 (App Router, Turbopack, Cache Components)
- **Language:** TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`)
- **UI & Styling:** React 19, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide React
- **Validation:** Zod v4
- **PDF Parsing:** PDF.js (`pdfjs-dist`, browser-side Web Worker `/pdf.worker.min.mjs`)
- **Database & Persistence:** Supabase PostgreSQL (`@supabase/supabase-js`) with offline browser Local Draft Mode fallback (`localStorage`)
- **LLM Inference (Local / Open-Weight):** Ollama (`qwen2.5:7b-instruct`) or OpenAI-compatible runtime (`vLLM`, `llama.cpp`, `LM Studio`)
- **SMTP Transport:** Nodemailer + local Mailpit for development testing
- **Testing:** Node.js built-in test runner (`node --test`) compiling TypeScript via `tsconfig.test.json`

---

## 4. Architecture & Module Boundaries

ReachForge is built as a **modular monolith** inside Next.js App Router. React components never embed matching weights, DNS lookups, LLM credentials, or SMTP credentials; server secrets remain strictly inside server modules and Node.js API routes.

```mermaid
flowchart LR
  UI["Client UI (/profile, /discover, /matches, /emails, /outreach)"]
  Local["Browser Local Draft Mode (localStorage + PDF.js Worker)"]
  API["Next.js Node.js API Routes (/api/emails/validate, /api/outreach/generate, /api/outreach/test-send)"]
  Catalog["Validated Seed Catalog (src/data/seed/*.json)"]
  Matching["Deterministic Matching Engine (src/services/matching/)"]
  LLM["LlmProviderAdapter (Ollama / OpenAI-Compatible)"]
  DNS["node:dns/promises MX Lookup"]
  SMTP["Nodemailer SmtpTransportAdapter -> Mailpit / SMTP"]
  Supa["Supabase PostgreSQL (0001–0006 migrations + RLS)"]

  UI --> Local
  UI --> Matching
  UI --> API
  API --> Catalog
  API --> Matching
  API --> DNS
  API --> LLM
  API --> SMTP
  UI -. optional anon client .-> Supa
  API -. server admin/client .-> Supa
```

Detailed per-phase methodology documents live in `docs/`:
- [Phase 5: Email Discovery & Verification Methodology](docs/phase-5-email-methodology.md)
- [Phase 6: AI-Powered Cold Email Generation Methodology](docs/phase-6-email-generation-methodology.md)
- [Phase 7: Controlled Test Sending & Activity Tracking Methodology](docs/phase-7-test-sending-methodology.md)
- [Phase 8: Internship Submission Checklist & Demo Runbook](docs/submission-checklist.md)

---

## 5. Local Installation Instructions

```bash
git clone <your-repo-url>
cd reachforge
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (redirects to `/dashboard`).
Health readiness check: [http://localhost:3000/api/health](http://localhost:3000/api/health).

ReachForge boots cleanly with an empty `.env.local` using the curated seed catalog and browser **Local Draft Mode** (`localStorage`).

---

## 6. Environment Configuration

Copy [`.env.example`](.env.example) to `.env.local`. Never commit `.env.local` or any secret-bearing file (`.env*` excluding `.env.example` is excluded in [`.gitignore`](.gitignore)).

### Browser-Safe Public Variables (`NEXT_PUBLIC_*`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Optional | `http://localhost:3000` | Public base URL of the app |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | — | Supabase project REST URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | — | Supabase anonymous/public key (protected by RLS) |

### Server-Only Variables (NEVER expose with `NEXT_PUBLIC_`)

| Variable | Category | Required | Default / Example | Purpose |
| --- | --- | --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Optional | — | Server-only admin client key (`src/lib/supabase/server.ts`) |
| `REACHFORGE_LLM_PROVIDER` | LLM | Optional | `ollama` | `ollama` or `openai_compatible` |
| `OLLAMA_BASE_URL` | LLM (Local) | Optional | `http://127.0.0.1:11434` | Local Ollama endpoint (disabled on hosted serverless) |
| `OLLAMA_MODEL` | LLM (Local) | Optional | `qwen2.5:7b-instruct` | Instruct model tag in Ollama |
| `LLM_COMPAT_BASE_URL` | LLM (Compat) | Optional | `https://...` | Remote/local OpenAI-compatible server base URL |
| `LLM_COMPAT_MODEL` | LLM (Compat) | Optional | — | Model identifier on compatible runtime |
| `LLM_COMPAT_API_KEY` | LLM (Compat) | Optional | — | Server-only bearer key if compatible endpoint requires auth |
| `REACHFORGE_LLM_TIMEOUT_MS` | LLM | Optional | `30000` | Request timeout (`1000–120000` ms) |
| `REACHFORGE_TEST_RECIPIENT_EMAIL` | SMTP Safety | Required for test send | `you@example.com` | Candidate-owned test destination; server rejects all others |
| `SMTP_HOST` | SMTP | Required for test send | `127.0.0.1` | Local Mailpit or production SMTP host |
| `SMTP_PORT` | SMTP | Required for test send | `1025` | SMTP port (`1025` for Mailpit, `587` for TLS relay) |
| `SMTP_SECURE` | SMTP | Optional | `false` | `true` for SMTPS (port `465`), `false` otherwise |
| `SMTP_USER` | SMTP | Optional | — | SMTP username (required if `SMTP_PASSWORD` is set) |
| `SMTP_PASSWORD` | SMTP | Optional | — | SMTP password (omitted for local Mailpit) |
| `SMTP_FROM_EMAIL` | SMTP | Required for test send | `noreply@reachforge.local` | Envelope sender address |
| `SMTP_FROM_NAME` | SMTP | Optional | `ReachForge Test Dispatch` | Display sender name |
| `SMTP_TIMEOUT_MS` | SMTP | Optional | `10000` | Connection/socket timeout (`1000–60000` ms) |

---

## 7. Database & Supabase Migration Guide

All SQL migrations reside in [`supabase/migrations/`](supabase/migrations/) and are strictly additive:

1. `0001_initial_schema.sql` — Core 8 tables (`candidates`, `startups`, `founders`, `founder_emails`, `source_evidence`, `founder_matches`, `outreach_drafts`, `outreach_events`), indexes, triggers, and consistency check constraints.
2. `0002_research_status_fields.sql` — `research_status` fields on `startups` and `founders`.
3. `0003_founder_email_research_workflow.sql` — `email_research_status`, `email_research_notes`, `email_research_attempts`, `email_last_researched_at` on `founders`; `syntax_valid`, `dns_check_status` on `founder_emails`.
4. `0004_outreach_draft_generation_metadata.sql` — `tone`, `evidence_references`, `generation_provider`, `model_identifier`, `generated_at` on `outreach_drafts`.
5. `0005_outreach_activity_events.sql` — `status`, `provider`, `smtp_message_id`, `error_code`, `error_message`, `metadata`, updated `event_type` and `chk_test_send_flag` checks on `outreach_events`.
6. `0006_row_level_security_policies.sql` — Enables RLS on all 8 tables, exposes read-only `SELECT` on public catalog records (`startups`, `founders`, non-private `founder_emails` and `source_evidence`), and blocks anonymous REST access to candidate-owned tables (`candidates`, `founder_matches`, `outreach_drafts`, `outreach_events`).

### Applying Migrations Manually (Supabase CLI or SQL Editor)

Using Supabase CLI:
```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```
Or run files `0001` through `0006` sequentially in the Supabase Dashboard **SQL Editor**.

> **Note on verification:** Live database integration has **not** been executed against a hosted Supabase instance in this repository; browser Local Draft Mode and mocked Supabase repository tests cover the repository boundary locally.

---

## 8. Local Ollama Setup & Model Requirements

1. Install [Ollama](https://ollama.com) on your machine (~8 GB RAM recommended for 7B quantized weights).
2. Pull the default instruct model and start the daemon:
   ```bash
   ollama pull qwen2.5:7b-instruct
   ollama serve
   ```
3. Keep `REACHFORGE_LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, and `OLLAMA_MODEL=qwen2.5:7b-instruct` in `.env.local`.
4. Open `/emails` and check the **Local / Open-Weight Inference State** card; when Ollama is offline, AI generation reports an honest setup hint and manual drafting stays enabled.

---

## 9. Mailpit Setup & Controlled Test-Email Workflow

[Mailpit](https://mailpit.axllent.org/) provides a zero-cost local SMTP catch-all inbox for verifying test dispatches safely:

```bash
docker run --rm -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Set `.env.local`:
```env
REACHFORGE_TEST_RECIPIENT_EMAIL=your.name@example.edu
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM_EMAIL=noreply@reachforge.local
```

In `/emails`, save a draft, click **Send test email to me**, confirm `REACHFORGE_TEST_RECIPIENT_EMAIL`, and inspect captured mail at [http://localhost:8025](http://localhost:8025).

> **Important:** SMTP acceptance (`250` response / `test_send_accepted`) confirms server handoff only and **never** proves inbox delivery.

---

## 10. Seed Data & Curated Research Methodology

- Located in `src/data/seed/` (`startups.json`, `founders.json`, `source-evidence.json`, `founder-emails.json`, `founder-email-research.json`).
- Dataset size: **20 Indian startups**, **45 founders**, **10 researched email records** (`4` `public_listed`, `6` `pattern_inferred`), **18 researched founder workflows** (`27` honestly left `not_researched`), and **97 `SourceEvidence` records**.
- Every factual attribute traces to cited official websites, filings, press releases, or partner directories; missing fields remain `null` or `unknown`. See [docs/phase-5-email-methodology.md](docs/phase-5-email-methodology.md).

---

## 11. Matching Algorithm & Scoring Explanation

Implemented deterministically in `src/services/matching/matching-engine.ts` with centralized weights (`src/services/matching/matching-config.ts`):

- **Skills overlap:** 30 pts
- **Project relevance:** 20 pts
- **Experience & role relevance:** 20 pts
- **Industry preference:** 15 pts
- **Startup stage preference:** 10 pts
- **Location preference:** 5 pts

Dimensions with missing candidate/startup/founder data are excluded from the evaluated denominator rather than penalized as mismatches, and each match surfaces both `overallScore` (`0–100`) and `evidenceCoveragePercentage` (`0–100%`).

---

## 12. AI Prompt Grounding & Anti-Hallucination Safeguards

See [docs/phase-6-email-generation-methodology.md](docs/phase-6-email-generation-methodology.md) for full details:
- Context builder redacts candidate personal emails and phone numbers (`[redacted-email]`, `[redacted-phone]`) and neutralizes prompt-injection tags inside untrusted research/CV text.
- Prompt isolates data in `<*_data>` XML blocks and caps prompt length (`MAX_PROMPT_CHARS = 12000`).
- Founders lacking verified `founder` `SourceEvidence` fall back to `"startup_fallback"` personalization.
- Model JSON output is validated strictly with Zod; unrecognized `usedEvidenceIds` and fabricated URLs are discarded, unfilled placeholders (`[Company]`, `{{name}}`) are rejected, and unavailable LLMs never fall back to fake AI drafts.

---

## 13. Test Commands & Verification

Run the complete local verification suite:

```bash
npm run validate:seed      # Zod + referential integrity check across all seed JSON files
npm run test:matching      # Explainable matching engine unit tests (13 tests)
npm run test:emails        # Syntax, mocked DNS MX, & discovery provenance tests (14 tests)
npm run test:generation    # Context, prompt, validation, adapter, & local draft tests (10 tests)
npm run test:send          # Recipient safety, mocked SMTP, & activity event tests (12 tests)
npx next typegen           # Next.js route type generation
npm run lint               # ESLint across app and services
npx tsc --noEmit           # Strict TypeScript compiler check
npm run build              # Production Next.js Turbopack build
```

All automated tests mock DNS resolvers, LLM HTTP endpoints, and SMTP transports so they run deterministically offline without live Ollama, Mailpit, or Supabase credentials.

---

## 14. Vercel Deployment Instructions

1. Push the repository to GitHub/GitLab/Bitbucket and import it into Vercel (Framework Preset: **Next.js**).
2. Configure environment variables in Vercel Project Settings (**Production**):
   - Set `NEXT_PUBLIC_APP_URL` to your deployed `https://<app>.vercel.app` domain.
   - Optionally set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY` (after applying migrations `0001`–`0006`).
   - **LLM on Vercel:** Default `http://127.0.0.1:11434` Ollama is automatically flagged as unavailable on hosted serverless runtimes. To enable AI generation on Vercel, configure `REACHFORGE_LLM_PROVIDER=openai_compatible`, `LLM_COMPAT_BASE_URL`, `LLM_COMPAT_MODEL`, and optional `LLM_COMPAT_API_KEY` pointing to a reachable remote open-weight endpoint; otherwise, Email Studio preserves full manual drafting cleanly.
   - **SMTP on Vercel:** Do **not** deploy Mailpit as a production mail server. Either leave SMTP unset (disabling test send honestly while keeping drafts and timelines functional) or configure an external SMTP relay (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `REACHFORGE_TEST_RECIPIENT_EMAIL`).
3. All API routes (`/api/emails/validate`, `/api/outreach/generate`, `/api/outreach/test-send`, `/api/health`) run on Next.js 16's default Node.js serverless runtime (compatible with `cacheComponents: true`, `node:dns/promises`, and Nodemailer).

---

## 15. Known Limitations

- **Local services vs. serverless hosting:** Local Ollama (`127.0.0.1:11434`) and local Mailpit (`127.0.0.1:1025`) only operate when running ReachForge locally unless pointed at reachable remote endpoints.
- **DNS MX checks != mailbox verification:** MX validation confirms domain mail exchangers only and never performs SMTP mailbox probing (`provesMailboxExistence: false`).
- **SMTP acceptance != inbox delivery:** Test-send confirmation indicates SMTP server acceptance only.
- **Persistence without Supabase Auth:** Without multi-user Supabase authentication, private candidate data stays safely in browser `localStorage` (`Local Draft Mode`); enabling hosted `Supabase` persistence with RLS `0006` protects tables from anonymous REST access and expects server-side or future `auth.uid()` auth scoping.
- **In-memory rate limiting:** Route sliding-window limiters (`15/min` generation, `30/min` DNS, `5/15m` test send) are per serverless instance.
- **Email research sample scope:** `18` of `45` founders have completed contact research (`10` email records, `8` negative results, `1` manual review); `27` remain `not_researched` rather than fabricated.

---

## 16. Cost Analysis

| Component | Local Development | Hosted Hobby Deployment |
| --- | --- | --- |
| Next.js Web App & Node APIs | `$0/month` | `$0/month` (Vercel Hobby) |
| Seed Catalog & Deterministic Matching | `$0/month` | `$0/month` |
| DNS MX Lookup (`node:dns/promises`) | `$0/month` | `$0/month` |
| Local Ollama (`qwen2.5:7b-instruct`) | `$0/month` (local compute) | Optional remote OSS runtime |
| Local Mailpit SMTP Sink | `$0/month` (Docker/local binary) | External SMTP relay only if desired |
| PostgreSQL (`Supabase Free Tier`) / `localStorage` | `$0/month` | `$0/month` (Free tier) |

---

## 17. Security & Privacy Considerations

- **No founder outreach or bulk campaigns:** ReachForge contains zero founder-targeted SMTP actions, bulk queues, sequences, or tracking pixels.
- **Hard server-side recipient lock:** `POST /api/outreach/test-send` rejects missing/invalid `REACHFORGE_TEST_RECIPIENT_EMAIL`, any alternate browser-supplied recipient (`403`), or collisions with researched founder addresses (`403`).
- **Credential & PII hygiene:** `SUPABASE_SERVICE_ROLE_KEY`, `LLM_COMPAT_API_KEY`, and `SMTP_PASSWORD` are isolated strictly to server modules; prompts scrub candidate emails/phones; error sanitizers strip credentials; `OutreachEvent` metadata blocks draft bodies and secrets; migration `0006` enables PostgreSQL RLS across all tables.
