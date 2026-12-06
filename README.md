# ReachForge

**ReachForge** is a career-networking and founder-outreach workspace built for students, aspiring engineers, and job seekers targeting Indian startups. It is **not** a bulk email marketing tool—every workflow emphasizes evidence-backed founder research, transparent matching rationale, strict separation between public and inferred email addresses, and safe outreach drafting.

---

## Current Status: Phase 1 (Foundation & Architecture)

Phase 1 establishes the modular monolith skeleton, strict TypeScript configuration, light-theme SaaS design tokens, Supabase client wiring (non-blocking when credentials are absent), PostgreSQL relational schema, and domain/service layer separation.

Feature implementation (CV parsing, startup catalog, matching engine, email discovery/MX inspection, and outreach workflows) begins in Phase 2.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`)
- **UI & Styling:** Tailwind CSS v4, shadcn/ui (`base-nova` + `@base-ui/react`), Lucide React
- **Validation:** Zod
- **Database:** Supabase PostgreSQL
- **CV Parsing (Phase 2):** PDF.js (`pdfjs-dist`)
- **Deployment Target:** Vercel (modular monolith)

---

## Architecture & Folder Structure

ReachForge follows a **modular monolith** architecture where UI components never embed domain rules or persistence logic directly:

```text
reachforge/
├── .env.example                     # Safe template for local environment variables
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql  # PostgreSQL schema for all 8 core entities
└── src/
    ├── app/
    │   ├── api/health/route.ts      # Readiness endpoint (reports config state, never secrets)
    │   ├── globals.css              # Light-theme design tokens & Tailwind v4 @theme bindings
    │   ├── layout.tsx               # Root layout & metadata
    │   └── page.tsx                 # Minimal Phase 1 entry & workspace readiness page
    ├── components/
    │   ├── layout/                  # Responsive navigation shell (SiteHeader)
    │   └── ui/                      # Reusable primitives (Button, Card, Badge)
    ├── lib/
    │   ├── email/                   # Email syntax & test-recipient safety helpers
    │   ├── env.ts                   # Zod-validated public & server env readers
    │   ├── parsing/                 # PDF.js CV parser adapter contract
    │   ├── supabase/                # Browser, server, and admin Supabase client factories
    │   └── utils.ts                 # Class merging (`cn`) utility
    ├── services/                    # Domain business-logic interfaces & safety invariants
    │   ├── candidate/               # Candidate profile & CV parsing contract
    │   ├── discovery/               # Startup & founder discovery contract
    │   ├── email/                   # Email discovery & MX metadata contract
    │   ├── matching/                # Modular deterministic matching contract
    │   ├── outreach/                # Draft generation & test-only send guardrails
    │   └── research/                # Founder background & SourceEvidence contract
    └── types/
        ├── database.ts              # Supabase PostgreSQL Database types
        └── domain.ts                # Core domain Zod schemas & TypeScript types
```

---

## Database Schema & Relationships

Defined in [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) and typed in [`src/types/database.ts`](src/types/database.ts):

1. **`candidates`** — Candidate profile, skills, role/stage/industry preferences, and parsed CV metadata.
2. **`startups`** — Indian startup records (industry, stage, HQ city, domain, tech stack, primary source URL).
3. **`founders`** (`startup_id -> startups.id`) — Founder profiles, roles, social/public links, and prior background.
4. **`founder_emails`** (`founder_id -> founders.id`) — Multiple email records per founder, enforcing `discovery_method` (`public_listed` | `pattern_inferred` | `candidate_supplied`), `is_public`, and verification status (`domain_mx_valid` explicitly records domain MX presence only—never mailbox existence).
5. **`source_evidence`** (`startup_id | founder_id | founder_email_id`) — Provenance records with `source_kind`, `source_url`, `excerpt`, and `captured_at` supporting multiple evidence records per founder.
6. **`founder_matches`** (`candidate_id`, `founder_id`, `startup_id`) — Explainable compatibility scores (`overall_score`, sub-scores, `matched_skills`, `relevance_reasons` JSONB).
7. **`outreach_drafts`** (`candidate_id`, `founder_id`, optional `founder_email_id`, `match_id`) — Editable cold-email drafts with personalization signal provenance.
8. **`outreach_events`** (`draft_id`, `candidate_id`, `founder_id`) — Audit log for draft edits, clipboard copies, external send logging, and test sends (`is_test_send = true` restricted strictly to the candidate's own email).

---

## Core Engineering Guardrails

- **No fabricated data:** Startup, founder, email, and candidate records must originate from real inputs or cited sources.
- **Public vs. inferred separation:** Pattern-inferred emails are always flagged separately from publicly listed emails.
- **Honest verification semantics:** DNS/MX checks confirm domain mail routing only; ReachForge never claims MX validation proves mailbox existence.
- **No external LLM requirement:** Core matching and draft generation work deterministically using free, open-source tooling.
- **Safe outreach:** ReachForge never sends automated emails to real founders; test sends are strictly restricted to the candidate's own email address.

---

## Getting Started Locally

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Optional environment configuration:**

   Copy `.env.example` to `.env.local` (not required to boot Phase 1):

   ```bash
   cp .env.example .env.local
   ```

3. **Run development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) (and [http://localhost:3000/api/health](http://localhost:3000/api/health) for JSON readiness status).

4. **Verify lint and production build:**

   ```bash
   npm run lint
   npm run build
   ```

---

## Methodology Documentation Plan

Architecture and implementation decisions are structured to support the required methodology document under these exact nine headings:

1. Approach
2. Data sourcing
3. Email-finding method
4. Matching and personalisation
5. Tools and AI used
6. Tech stack and architecture
7. Costs
8. Limitations and trade-offs
9. Beyond the product
