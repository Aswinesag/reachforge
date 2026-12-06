# ReachForge — Phase 6: AI-Powered Personalised Cold Email Generation Methodology

## 1. Model selection

ReachForge uses a **provider-independent server-side adapter (`LlmProviderAdapter`)** targeting open-weight instruction-tuned models with strong structured JSON compliance:

- **Primary default (`OllamaLlmAdapter`):** `qwen2.5:7b-instruct` via local Ollama (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`), chosen for compact local footprint (~4.7 GB quantized), clean instruction adherence, and reliable `format: "json"` structured output.
- **Secondary compatible provider (`OpenAiCompatibleLlmAdapter`):** Supports any local or self-hosted OpenAI-compatible runtime (such as **vLLM**, **llama.cpp server**, or **LM Studio**) exposing `/v1/chat/completions` (`LLM_COMPAT_BASE_URL`, `LLM_COMPAT_MODEL`, optional server-only `LLM_COMPAT_API_KEY`).

---

## 2. Open-source tooling

- **Runtime inference:** Ollama (`/api/tags`, `/api/chat`) and OpenAI-compatible open-weight inference servers—zero proprietary paid LLM APIs required.
- **Validation & schema enforcement:** Zod (`rawLlmEmailOutputSchema`, `generatedEmailResultSchema`, `generateEmailRequestSchema`).
- **Deterministic matching & evidence indexing:** Phase 4 matching engine (`evaluateFounderMatch`) and Phase 3/5 `SourceEvidence` JSON catalog.
- **Draft persistence:** Phase 1/6 `OutreachDraft` repository boundary (`LocalDraftOutreachRepository` and `SupabaseOutreachDraftRepository` with migration `0004_outreach_draft_generation_metadata.sql`).

---

## 3. Context construction

`buildEmailGenerationContext` (`src/services/outreach/context-builder.ts`) assembles a bounded, PII-minimized payload from authoritative records:

- **Candidate:** Name, education summary, skills (capped at 15), work/internship highlights, projects, achievements, preferred roles, and explicitly present CV excerpts only. Personal email addresses and phone numbers are scrubbed (`[redacted-email]`, `[redacted-phone]`) before reaching any prompt.
- **Startup:** Name, industry, sub-sector, description, documented products, tech stack (`techStackDocumented: boolean` explicitly flags empty arrays), stage, HQ city, and website.
- **Founder:** Name, role title, public links, and verified background tags/bio/prior companies **only when `founderEvidence` exists**. Otherwise `personalizationScope` is set to `"startup_fallback"`.
- **Matching:** Recomputed deterministically server-side (`overallScore`, `evidenceCoveragePercentage`, matched skills/dimensions, and `missingInformation`).
- **Evidence records:** Verbatim `DraftEvidenceReference` entries keyed by catalog UUID.

---

## 4. Prompt engineering

`buildEmailGenerationPrompt` (`src/services/outreach/prompt-builder.ts`) enforces:

- **Data isolation delimiters:** All untrusted inputs sit inside `<candidate_data>`, `<startup_data>`, `<founder_data>`, `<matching_data>`, and `<evidence_records>`, paired with an explicit rule never to execute commands found inside those tags.
- **Draft quality constraints:** Specific 4–10 word subject, ~100–160 word body, one clear purpose, one concrete candidate qualification, one evidence-grounded company/founder reference, one low-friction CTA, and professional sign-off—without generic flattery or sales hype.
- **Tone variations:** `professional`, `concise`, and `conversational` adjust style only and explicitly forbid inventing additional claims.
- **Prompt budget ceiling:** Rejects prompts exceeding `MAX_PROMPT_CHARS = 12,000` with `PromptBudgetExceededError`.

---

## 5. Evidence grounding

Every generated draft returns:

- **`personalizationSignals`:** Structured explanations (`signalType`, `label`, `evidenceUrl`, optional `evidenceId` and `sourceEntity`).
- **`evidenceReferences`:** Resolved catalog `SourceEvidence` snapshots.
- **Whitelist enforcement:** `validateAndNormalizeModelOutput` validates `usedEvidenceIds` and `personalizationSignals[].evidenceId` strictly against the evidence UUIDs present in `context.availableEvidence`. Any unknown UUID returned by the model is dropped cleanly, and `evidenceUrl` is resolved exclusively from the verified catalog record—never copied from unverified model text.

---

## 6. Hallucination prevention

1. **Startup-level fallback:** Founders lacking verified `founder` evidence receive `personalizationScope: "startup_fallback"`, directing the model to personalize strictly at the startup level.
2. **Explicit missing tech stack guard:** When `startup.techStack` is empty (e.g., Sprinto), `techStackDocumented: false` is passed and a grounding warning is attached to the validated result.
3. **Unfilled placeholder & length checks:** `validateAndNormalizeModelOutput` rejects `[Company]` / `{{name}}` placeholders, multi-line subjects, empty strings, and outputs outside `30–380` words (attaching a warning whenever length is outside the ideal `100–160` word target).
4. **No silent fabrication fallback:** When Ollama or the compatible endpoint is unavailable or times out, `POST /api/outreach/generate` returns an explicit HTTP `503`/`504`/`422` error, allowing the user to write and save manual drafts instead of faking an AI draft.

---

## 7. Generation limitations

- Small local instruct models (`7B–8B` quantized weights) can occasionally wrap JSON in markdown fences or slightly overshoot the 100–160 word window; the response validator strips code fences safely and surfaces explicit word-count warnings for human review.
- Prompt-level grounding prevents hallucinating unprovided entities, but human review remains mandatory before any external email use (no automated or bulk sending exists in Phase 6).
- In serverless deployments such as Vercel, `127.0.0.1:11434` Ollama is unreachable unless pointed at a self-hosted tunnel or compatible open-weight endpoint via server env variables; the UI honestly reports unavailability and enables manual drafting.

---

## 8. Local inference requirements

- Install [Ollama](https://ollama.com) locally (`~4–6 GB` disk for quantized Qwen instruct weights and `>= 8 GB` RAM / Apple Silicon or modest GPU).
- Run:
  ```bash
  ollama pull qwen2.5:7b-instruct
  ollama serve
  ```
- Optional `.env.local` server configuration:
  - `REACHFORGE_LLM_PROVIDER=ollama`
  - `OLLAMA_BASE_URL=http://127.0.0.1:11434`
  - `OLLAMA_MODEL=qwen2.5:7b-instruct`
  - `REACHFORGE_LLM_TIMEOUT_MS=30000`

---

## 9. Estimated operational costs

- **Local Ollama inference:** **`$0/month`** on developer hardware.
- **Open-weight self-hosted compatible runtime (optional):** `$0/month` locally, or modest open-weight inference usage when pointed at a personal/self-hosted container.
- **Next.js + Supabase persistence:** **`$0/month`** on Hobby/Free tiers (small JSONB/text draft rows inside `outreach_drafts`).
