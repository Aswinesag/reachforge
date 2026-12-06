# ReachForge — Phase 5: Email Discovery & Verification Methodology

## 1. Discovery sources

ReachForge discovers founder contact information exclusively through ethical, publicly accessible sources without bypassing authentication walls, scraping protected platforms, or querying leaked credential/contact dumps:

- **Official company contact & regulatory disclosure pages** (e.g., `zerodha.com` escalation matrix listing `nithin.k@zerodha.com`).
- **Official regulatory & exchange filings** (e.g., NSE disclosures referencing `nithin@zerodha.com`).
- **Public partner & collaboration directories** (e.g., Breast Cancer Hub referencing `geetha@niramai.com`, Saur Energy industry directory referencing `nikhil@solarsquare.in`).
- **Official company press & team contact disclosures** (e.g., `bolna.ai` publishing `sonam@bolna.ai`, establishing a documented `first@bolna.ai` convention).
- **Public developer profiles & repositories** (e.g., GitHub organizations and contributor profiles checked for public contact handles, returning explicit `no_public_email_found` when omitted).

---

## 2. Research methodology

1. **Startup-first domain confirmation:** Confirm the startup's official primary domain from Phase 3 `Startup` records before inspecting contact channels.
2. **Primary source search:** Query official contact pages, press kits, regulatory disclosures, academic publications, and public partner directories for explicit founder emails.
3. **Convention observation (when direct address is absent):** Look for a verifiable, published team-member email on the exact same official corporate domain (e.g., `sonam@bolna.ai`, `geetha@niramai.com`, `nikhil@solarsquare.in`) rather than generating blind permutations.
4. **Explicit negative recording:** When only generic role addresses (`support@`, `hello@`, `partner@`, `sales@`) or web contact forms exist, record `no_public_email_found` with the attempted sources rather than fabricating an email.
5. **Cross-domain caution:** When a press/PR contact uses an alternate TLD or domain (e.g., `gowthami.k@darwinbox.in` vs `darwinbox.com`), flag the founder as `needs_manual_review` instead of inferring across mismatched domains.

---

## 3. Public versus inferred addresses

ReachForge strictly separates three discovery methods (`discovery_method`) in both PostgreSQL (`founder_emails`) and UI badges:

- **`public_listed` (`is_public = true`):** An address explicitly published in a credible public source tied directly to the founder, accompanied by a `founder_email` `SourceEvidence` record with `sourceUrl` and `excerpt`.
- **`pattern_inferred` (`is_public = false`):** An address constructed from a documented company convention (`inference_pattern` + separate `SourceEvidence` citing the observed pattern example). Never displayed as publicly listed or mailbox-verified.
- **`candidate_supplied` (`is_public = false`):** An address entered manually by the candidate (`source_kind = 'candidate_provided'`), clearly marked as user-supplied and not independently verified.

---

## 4. Syntax validation

Implemented in `src/lib/email/validation.ts` (`validateEmailSyntax`, `validateEmailDomain`):

- Enforces total length `<= 254`, exactly one `@`, and rejects whitespace and invalid delimiters (`<>()[]\,;:`).
- Validates the **local part** (`1–64` chars, allowed RFC unquoted characters, no leading/trailing/consecutive dots).
- Validates the **domain independently** (`1–253` chars, at least two valid hostname labels `1–63` chars without leading/trailing hyphens, alphabetic TLD `2–24` chars, rejecting IP-literal brackets).

---

## 5. DNS MX validation

Implemented server-side in `src/services/email/email-validation.service.ts` (`checkDomainMxWithDns`) using Node.js `node:dns/promises` (`resolveMx`):

- Runs on demand via a restricted `POST /api/emails/validate` endpoint (limited to known catalog founders, domain-scoped for non-candidate-supplied checks, and rate-limited per caller).
- Guards against hanging lookups via a `3500ms` timeout (`Promise.race` with timer cleanup).
- Classifies outcomes distinctly as `mx_found` (`mxHosts` sorted by MX priority), `no_mx` (`ENODATA` / `ENOTFOUND` / empty record list), `timeout`, or `dns_error` (`ESERVFAIL`, `EAI_AGAIN`, etc.).

---

## 6. Why MX validation cannot prove mailbox existence

An **MX (Mail Exchanger) DNS record** only declares which mail servers are configured to accept email for a **domain** (e.g., Google Workspace or Microsoft 365 hosts for `company.com`). It does **not** confirm that a specific local-part mailbox (`first@company.com`) exists, is active, is not an alias/catch-all, or accepts inbound mail from external senders.

ReachForge intentionally avoids aggressive SMTP `RCPT TO` probing because modern mail providers frequently block probing IPs, throttle connections, or return false-positive responses on catch-all domains. Accordingly, `provesMailboxExistence` is hardcoded to `false` across all validation interfaces, and `domain_mx_valid` is always labeled *"Domain MX valid (mailbox unverified)"*.

---

## 7. Failed research attempts

In our researched sample of **18 founders**, **9 founders** did not yield a usable public or safely inferable email:

- **8 `no_public_email_found`:** Appsmith (`Abhishek Nayak`, `Arpit Mohan`, `Nikhil Nandagopal` — only `support@`/`sales@` and GitHub handles without exposed emails), Sarvam AI (`Vivek Raghavan`, `Pratyush Kumar` — web contact form only), Decentro (`Rohit Taneja` — `hello@`/`support@`/`pgsupport@` only), Qure.ai (`Prashant Warier`, `Pooja Rao` — `partner@`/`support@`/`secretarial@` only).
- **1 `needs_manual_review`:** Darwinbox (`Chaitanya Peddi` — PR contact uses `@darwinbox.in` while primary corporate website uses `darwinbox.com`).

Recording negative attempts prevents repeat manual searches and documents coverage gaps honestly.

---

## 8. Coverage limitations

- Out of **45** total founders across **20** Indian startups, **18** were researched in Phase 5 and **27** remain `not_researched` in the workflow queue.
- **10** email records were documented (`4` `public_listed`, `6` `pattern_inferred`, `0` `candidate_supplied` in seed).
- Public founder emails are uncommon in modern SaaS/AI startups due to spam prevention and contact-form routing; pattern inference is only used when an explicit same-domain convention exists.
- Without live Supabase credentials, manual additions and DNS revalidation updates persist locally in browser `localStorage` via `LocalDraftEmailResearchRepository`.

---

## 9. Estimated scaling costs

- **DNS MX validation (`node:dns/promises`):** `$0/month` (uses standard UDP/TCP DNS queries directly from Next.js server functions on Vercel).
- **Storage & persistence (Supabase Free Tier):** `$0/month` (PostgreSQL row volume for hundreds of startups/founders and thousands of `SourceEvidence` rows fits well within the 500 MB free tier).
- **Manual/semi-automated research:** `$0/month` using public web search and official startup pages (no paid Apollo, Hunter, Clearbit, or paid LLM APIs required).

---

## 10. Future improvements

- Batch server-side DNS MX refresh job (rate-limited) to populate `mxHosts` and `mxCheckedAt` across seed records when deployed online.
- Full Supabase RLS policies and authenticated persistence sync for multi-user research logs.
- Integration with Phase 6 modular cold-email drafting (using only `public_listed` or explicitly candidate-reviewed addresses with clear UI warnings on `pattern_inferred` targets).
