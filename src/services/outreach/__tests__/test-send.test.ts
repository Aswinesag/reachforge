import assert from "node:assert/strict";
import test, { describe } from "node:test";
import type { Founder, Startup } from "../../../types";
import {
  LocalDraftOutreachEventRepository,
  SupabaseOutreachEventRepository,
  type BrowserSupabaseLike,
} from "../outreach-events.repository";
import { LocalDraftOutreachRepository } from "../outreach-repository";
import {
  getPublicSmtpStatus,
  NodemailerSmtpAdapter,
  resolveSafeTestRecipient,
  SmtpDispatchError,
  type RawSmtpEnvInput,
} from "../smtp-adapter";
import {
  handleControlledTestSendRequest,
  SlidingWindowRateLimiter,
} from "../test-send-handler";
import { executeControlledTestSend } from "../test-send.service";

const STARTUP_ID = "10000000-0000-4000-8000-000000000010";
const FOUNDER_ID = "20000000-0000-4000-8000-000000000026";
const DRAFT_ID = "40000000-0000-4000-8000-000000000001";
const CANDIDATE_UUID = "50000000-0000-4000-8000-000000000001";

function createTestStartup(): Startup {
  const now = "2026-12-06T12:00:00.000Z";
  return {
    id: STARTUP_ID,
    name: "Niramai",
    slug: "niramai",
    websiteUrl: "https://www.niramai.com",
    domain: "niramai.com",
    hqCity: "Bengaluru",
    country: "India",
    industry: "Healthtech & Diagnostics",
    subSector: "AI Thermal Breast Cancer Screening",
    stage: "series_a",
    employeeBand: null,
    foundedYear: 2016,
    shortDescription: "AI thermal imaging diagnostics startup.",
    techStack: ["Python", "PyTorch"],
    hiringFocus: ["ML / AI Engineer"],
    primarySourceUrl: "https://www.niramai.com",
    lastVerifiedAt: now,
    researchStatus: "corroborated",
    createdAt: now,
    updatedAt: now,
  };
}

function createTestFounder(): Founder {
  const now = "2026-12-06T12:00:00.000Z";
  return {
    id: FOUNDER_ID,
    startupId: STARTUP_ID,
    fullName: "Geetha Manjunath",
    roleTitle: "Co-Founder & CEO",
    isPrimaryContact: true,
    linkedinUrl: "https://www.linkedin.com/in/geethamanjunath",
    githubUrl: null,
    xHandle: null,
    personalSiteUrl: null,
    bioSummary: "Co-Founder & CEO at Niramai.",
    backgroundTags: ["Healthcare AI"],
    educationSummary: "PhD IISc Bengaluru",
    priorCompanies: ["Xerox Research Centre India"],
    lastResearchedAt: now,
    researchStatus: "corroborated",
    createdAt: now,
    updatedAt: now,
  };
}

function createValidEnv(overrides: Partial<RawSmtpEnvInput> = {}): RawSmtpEnvInput {
  return {
    REACHFORGE_TEST_RECIPIENT_EMAIL: "candidate.self@example.edu.in",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    SMTP_SECURE: "false",
    SMTP_FROM_EMAIL: "noreply@reachforge.local",
    SMTP_FROM_NAME: "ReachForge Test Dispatch",
    SMTP_TIMEOUT_MS: "5000",
    ...overrides,
  };
}

function withMockLocalStorage(run: () => Promise<void>): Promise<void> {
  const store = new Map<string, string>();
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => store.set(key, val),
      removeItem: (key: string) => store.delete(key),
    },
  };
  return run().finally(() => {
    (globalThis as { window?: unknown }).window = originalWindow;
  });
}

describe("ReachForge Phase 7 Controlled Test Sending & Activity Tracking", () => {
  describe("Recipient safety enforcement", () => {
    test("blocks dispatch when REACHFORGE_TEST_RECIPIENT_EMAIL is missing", () => {
      assert.throws(
        () =>
          resolveSafeTestRecipient({
            rawTestRecipientEnv: undefined,
          }),
        (err: unknown) =>
          err instanceof SmtpDispatchError && err.code === "TEST_RECIPIENT_MISSING"
      );
    });

    test("blocks dispatch when REACHFORGE_TEST_RECIPIENT_EMAIL is invalid", () => {
      assert.throws(
        () =>
          resolveSafeTestRecipient({
            rawTestRecipientEnv: "not-a-valid-email",
          }),
        (err: unknown) =>
          err instanceof SmtpDispatchError && err.code === "TEST_RECIPIENT_INVALID"
      );
    });

    test("rejects alternate browser-supplied recipient", async () => {
      const env = createValidEnv();
      const response = await handleControlledTestSendRequest({
        clientKey: "127.0.0.1",
        rateLimiter: new SlidingWindowRateLimiter(),
        rawEnv: env,
        resolveCatalogTarget: () => ({
          founder: createTestFounder(),
          startup: createTestStartup(),
          founderEmailAddresses: ["geetha@niramai.com"],
        }),
        rawBody: {
          draftId: DRAFT_ID,
          founderId: FOUNDER_ID,
          confirmed: true,
          requestedRecipient: "attacker@external.com",
          draftSnapshot: {
            id: DRAFT_ID,
            candidateId: "local-candidate",
            founderId: FOUNDER_ID,
            subject: "ML Internship Inquiry",
            body: "Hello Geetha, sharing my PyTorch experience.",
            status: "draft",
          },
        },
      });

      assert.equal(response.status, 403);
      assert.equal(response.body.code, "RECIPIENT_MISMATCH");
      assert.equal(response.body.accepted, false);
    });

    test("prevents founder email address from ever being used as test destination", async () => {
      const env = createValidEnv({
        REACHFORGE_TEST_RECIPIENT_EMAIL: "geetha@niramai.com",
      });
      const response = await handleControlledTestSendRequest({
        clientKey: "127.0.0.1",
        rateLimiter: new SlidingWindowRateLimiter(),
        rawEnv: env,
        resolveCatalogTarget: () => ({
          founder: createTestFounder(),
          startup: createTestStartup(),
          founderEmailAddresses: ["geetha@niramai.com"],
        }),
        rawBody: {
          draftId: DRAFT_ID,
          founderId: FOUNDER_ID,
          confirmed: true,
          draftSnapshot: {
            id: DRAFT_ID,
            candidateId: "local-candidate",
            founderId: FOUNDER_ID,
            subject: "ML Internship Inquiry",
            body: "Hello Geetha, sharing my PyTorch experience.",
            status: "draft",
          },
        },
      });

      assert.equal(response.status, 403);
      assert.equal(response.body.code, "FOUNDER_RECIPIENT_FORBIDDEN");
    });

    test("dispatches exclusively to configured candidate-owned test recipient", async () => {
      const sentTargets: string[] = [];
      const adapter = new NodemailerSmtpAdapter({
        config: {
          host: "127.0.0.1",
          port: 1025,
          secure: false,
          fromEmail: "noreply@reachforge.local",
          fromName: "ReachForge Test",
          timeoutMs: 3000,
        },
        transporterFactory: () => ({
          sendMail: async (opts) => {
            sentTargets.push(opts.to);
            return {
              messageId: "<test-msg-1@reachforge.local>",
              accepted: [opts.to],
              rejected: [],
              response: "250 Ok: queued",
            };
          },
        }),
      });

      const response = await handleControlledTestSendRequest({
        clientKey: "127.0.0.1",
        rateLimiter: new SlidingWindowRateLimiter(),
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
        resolveCatalogTarget: () => ({
          founder: createTestFounder(),
          startup: createTestStartup(),
          founderEmailAddresses: ["geetha@niramai.com"],
        }),
        rawBody: {
          draftId: DRAFT_ID,
          founderId: FOUNDER_ID,
          confirmed: true,
          draftSnapshot: {
            id: DRAFT_ID,
            candidateId: "local-candidate",
            founderId: FOUNDER_ID,
            subject: "PyTorch Internship Inquiry",
            body: "Dear Dr. Manjunath, I am reaching out regarding ML engineering.",
            status: "ready",
          },
        },
      });

      assert.equal(response.status, 200);
      assert.equal(response.body.accepted, true);
      assert.deepEqual(sentTargets, ["candidate.self@example.edu.in"]);
      assert.match(
        String(response.body.message),
        /SMTP server accepted/i
      );
      assert.doesNotMatch(String(response.body.message), /delivered successfully/i);
    });
  });

  describe("SMTP transport, errors, secrets & partial failures", () => {
    test("missing SMTP configuration produces clear error and never exposes secrets", async () => {
      const status = getPublicSmtpStatus({
        REACHFORGE_TEST_RECIPIENT_EMAIL: "candidate.self@example.edu.in",
        SMTP_USER: "secret-smtp-user",
        SMTP_PASSWORD: "super-secret-password-999",
      });
      assert.equal(status.configured, false);
      assert.equal(status.smtpConfigured, false);
      assert.ok(status.smtpError?.includes("SMTP_HOST"));
      assert.ok(!JSON.stringify(status).includes("super-secret-password-999"));
      assert.ok(!JSON.stringify(status).includes("secret-smtp-user"));

      const unconfiguredAdapter = new NodemailerSmtpAdapter({
        config: null,
        configError: status.smtpError,
      });

      await assert.rejects(
        () =>
          executeControlledTestSend({
            draft: {
              id: DRAFT_ID,
              candidateId: "local-candidate",
              founderId: FOUNDER_ID,
              subject: "Test",
              body: "Test body",
              status: "draft",
            },
            founder: createTestFounder(),
            startup: createTestStartup(),
            founderEmailAddresses: ["geetha@niramai.com"],
            rawEnv: createValidEnv({ SMTP_HOST: "", SMTP_PORT: "" }),
            smtpAdapter: unconfiguredAdapter,
          }),
        (err: unknown) =>
          err instanceof SmtpDispatchError && err.code === "SMTP_NOT_CONFIGURED"
      );
    });

    test("records failure event and redacts credentials on SMTP rejection / auth failure", async () => {
      const adapter = new NodemailerSmtpAdapter({
        config: {
          host: "smtp.example.com",
          port: 587,
          secure: false,
          user: "smtp-user-abc",
          password: "top-secret-password-xyz",
          fromEmail: "noreply@reachforge.local",
          fromName: "ReachForge Test",
          timeoutMs: 3000,
        },
        transporterFactory: () => ({
          sendMail: async () => {
            const err = new Error(
              "Invalid login for password=top-secret-password-xyz smtp://smtp-user-abc:top-secret-password-xyz@smtp.example.com"
            ) as Error & { code?: string; responseCode?: number };
            err.code = "EAUTH";
            err.responseCode = 535;
            throw err;
          },
        }),
      });

      const outcome = await executeControlledTestSend({
        draft: {
          id: DRAFT_ID,
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          subject: "Internship",
          body: "Hello founder.",
          status: "draft",
        },
        founder: createTestFounder(),
        startup: createTestStartup(),
        founderEmailAddresses: ["geetha@niramai.com"],
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
      });

      assert.equal(outcome.accepted, false);
      assert.equal(outcome.errorCode, "SMTP_AUTH_FAILED");
      assert.equal(outcome.events.length, 2);
      assert.equal(outcome.events[0]?.eventType, "test_send_requested");
      assert.equal(outcome.events[1]?.eventType, "test_send_failed");
      assert.ok(!outcome.message.includes("top-secret-password-xyz"));
      assert.ok(!outcome.message.includes("smtp-user-abc"));
    });

    test("handles SMTP timeouts safely and records test_send_failed", async () => {
      const adapter = new NodemailerSmtpAdapter({
        config: {
          host: "127.0.0.1",
          port: 1025,
          secure: false,
          fromEmail: "noreply@reachforge.local",
          fromName: "ReachForge Test",
          timeoutMs: 30,
        },
        transporterFactory: () => ({
          sendMail: async () =>
            await new Promise(() => {
              // Never resolves to simulate hanging SMTP socket
            }),
        }),
      });

      const outcome = await executeControlledTestSend({
        draft: {
          id: DRAFT_ID,
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          subject: "Timeout test",
          body: "Testing socket timeout safety.",
          status: "draft",
        },
        founder: createTestFounder(),
        startup: createTestStartup(),
        founderEmailAddresses: ["geetha@niramai.com"],
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
      });

      assert.equal(outcome.accepted, false);
      assert.equal(outcome.errorCode, "SMTP_TIMEOUT");
      assert.equal(outcome.events[1]?.eventType, "test_send_failed");
    });

    test("does not retry SMTP automatically if post-acceptance event persistence fails", async () => {
      let sendCallCount = 0;
      const adapter = new NodemailerSmtpAdapter({
        config: {
          host: "127.0.0.1",
          port: 1025,
          secure: false,
          fromEmail: "noreply@reachforge.local",
          fromName: "ReachForge Test",
          timeoutMs: 3000,
        },
        transporterFactory: () => ({
          sendMail: async (opts) => {
            sendCallCount += 1;
            return {
              messageId: "<accepted-once@reachforge.local>",
              accepted: [opts.to],
              rejected: [],
              response: "250 Accepted",
            };
          },
        }),
      });

      const outcome = await executeControlledTestSend({
        draft: {
          id: DRAFT_ID,
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          subject: "Partial failure check",
          body: "Should dispatch exactly once.",
          status: "draft",
        },
        founder: createTestFounder(),
        startup: createTestStartup(),
        founderEmailAddresses: ["geetha@niramai.com"],
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
        persistEvent: async (ev) => {
          if (ev.eventType === "test_send_accepted") {
            throw new Error("DB write temporarily unavailable");
          }
          return { persisted: true };
        },
      });

      assert.equal(sendCallCount, 1);
      assert.equal(outcome.accepted, true);
      assert.ok(outcome.persistenceWarning?.includes("No duplicate send"));
      assert.equal(outcome.events[1]?.eventType, "test_send_accepted");
    });
  });

  describe("Activity tracking, local & mocked Supabase persistence, API & rate limit", () => {
    test("records draft creation and updates without duplicating identical saves, and strips sensitive metadata", async () => {
      await withMockLocalStorage(async () => {
        const draftRepo = new LocalDraftOutreachRepository();
        const eventRepo = new LocalDraftOutreachEventRepository();

        const created = await draftRepo.saveDraft({
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "Initial Subject",
          body: "Secret draft body that must not appear in event metadata.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "draft",
        });

        // Saving identically a second time should NOT append a duplicate draft_updated
        await draftRepo.saveDraft({
          id: created.draft.id,
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "Initial Subject",
          body: "Secret draft body that must not appear in event metadata.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "draft",
        });

        // Modifying subject triggers exactly one draft_updated event
        await draftRepo.saveDraft({
          id: created.draft.id,
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "Edited Subject",
          body: "Secret draft body that must not appear in event metadata.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "ready",
        });

        const history = await eventRepo.listEventsForDraft(created.draft.id);
        assert.equal(history.events.length, 2);
        assert.deepEqual(
          history.events.map((e) => e.eventType).sort(),
          ["draft_created", "draft_updated"]
        );
        assert.ok(
          !JSON.stringify(history.events).includes(
            "Secret draft body that must not appear"
          )
        );

        // Pre-existing draft without events returns empty list cleanly
        const emptyHistory = await eventRepo.listEventsForDraft(
          "99999999-9999-4999-8999-999999999999"
        );
        assert.equal(emptyHistory.events.length, 0);
      });
    });

    test("covers Supabase event repository with mocked client and honest unapplied-migration fallback", async () => {
      await withMockLocalStorage(async () => {
        const insertedRows: Array<Record<string, unknown>> = [];
        const mockSuccessClient = {
          from: () => ({
            insert: async (row: Record<string, unknown>) => {
              insertedRows.push(row);
              return { error: null };
            },
            select: () => ({
              order: () => ({
                limit: async () => ({
                  data: insertedRows,
                  error: null,
                }),
              }),
            }),
          }),
        } as unknown as BrowserSupabaseLike;

        const repo = new SupabaseOutreachEventRepository(() => mockSuccessClient);
        const rec = await repo.recordEvent({
          draftId: DRAFT_ID,
          candidateId: CANDIDATE_UUID,
          founderId: FOUNDER_ID,
          eventType: "test_send_accepted",
          status: "accepted",
          recipientEmail: "candidate.self@example.edu.in",
          provider: "nodemailer_smtp",
          smtpMessageId: "<msg-1@local>",
          metadata: { body: "must-be-stripped", noteCode: "ok" },
        });

        assert.equal(rec.mode, "supabase");
        assert.equal(rec.persistedToSupabase, true);
        assert.equal(insertedRows.length, 1);
        assert.equal(
          (rec.event.metadata as Record<string, unknown>).body,
          undefined
        );

        // Fallback when migration 0005 is not applied yet
        const mockErrorClient = {
          from: () => ({
            insert: async () => ({
              error: { message: 'column "status" does not exist' },
            }),
          }),
        } as unknown as BrowserSupabaseLike;

        const fallbackRepo = new SupabaseOutreachEventRepository(
          () => mockErrorClient
        );
        const fallbackRes = await fallbackRepo.recordEvent({
          draftId: DRAFT_ID,
          candidateId: CANDIDATE_UUID,
          founderId: FOUNDER_ID,
          eventType: "draft_created",
          status: "recorded",
        });

        assert.equal(fallbackRes.persistedToSupabase, false);
        assert.equal(fallbackRes.mode, "local_draft");
        assert.ok(fallbackRes.notice?.includes("Local Draft Mode only"));
      });
    });

    test("rejects unconfirmed or malformed payloads and enforces 5-per-15-min rate limit", async () => {
      const rateLimiter = new SlidingWindowRateLimiter(15 * 60 * 1000, 5);
      const adapter = new NodemailerSmtpAdapter({
        config: {
          host: "127.0.0.1",
          port: 1025,
          secure: false,
          fromEmail: "noreply@reachforge.local",
          fromName: "ReachForge Test",
          timeoutMs: 3000,
        },
        transporterFactory: () => ({
          sendMail: async (opts) => ({
            messageId: "<rate-test@local>",
            accepted: [opts.to],
            rejected: [],
            response: "250 Ok",
          }),
        }),
      });

      // Unconfirmed request rejected with 400
      const unconfirmed = await handleControlledTestSendRequest({
        clientKey: "client-a",
        rateLimiter,
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
        resolveCatalogTarget: () => ({
          founder: createTestFounder(),
          startup: createTestStartup(),
          founderEmailAddresses: ["geetha@niramai.com"],
        }),
        rawBody: {
          draftId: DRAFT_ID,
          founderId: FOUNDER_ID,
          confirmed: false,
        },
        nowMs: 1_000_000,
      });
      assert.equal(unconfirmed.status, 400);

      // Consume remaining 4 requests in window (total 5)
      for (let i = 0; i < 4; i += 1) {
        const okRes = await handleControlledTestSendRequest({
          clientKey: "client-a",
          rateLimiter,
          rawEnv: createValidEnv(),
          smtpAdapter: adapter,
          resolveCatalogTarget: () => ({
            founder: createTestFounder(),
            startup: createTestStartup(),
            founderEmailAddresses: ["geetha@niramai.com"],
          }),
          rawBody: {
            draftId: DRAFT_ID,
            founderId: FOUNDER_ID,
            confirmed: true,
            draftSnapshot: {
              id: DRAFT_ID,
              candidateId: "local-candidate",
              founderId: FOUNDER_ID,
              subject: "Valid Subject",
              body: "Valid body content.",
              status: "draft",
            },
          },
          nowMs: 1_000_000 + i * 1000,
        });
        assert.equal(okRes.status, 200);
      }

      // 6th attempt within 15 minutes is rate limited (429)
      const limited = await handleControlledTestSendRequest({
        clientKey: "client-a",
        rateLimiter,
        rawEnv: createValidEnv(),
        smtpAdapter: adapter,
        resolveCatalogTarget: () => ({
          founder: createTestFounder(),
          startup: createTestStartup(),
          founderEmailAddresses: ["geetha@niramai.com"],
        }),
        rawBody: {
          draftId: DRAFT_ID,
          founderId: FOUNDER_ID,
          confirmed: true,
        },
        nowMs: 1_010_000,
      });
      assert.equal(limited.status, 429);
      assert.equal(limited.body.code, "RATE_LIMITED");
    });
  });
});
