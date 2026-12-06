import assert from "node:assert/strict";
import test, { describe } from "node:test";
import type {
  CandidateOnboardingProfile,
  Founder,
  Startup,
} from "../../../types";
import {
  SupabaseCandidateRepository,
  type BrowserSupabaseCandidateClient,
} from "../../candidate/candidate-repository";
import {
  LocalDraftOutreachEventRepository,
  SupabaseOutreachEventRepository,
  type BrowserSupabaseLike,
} from "../outreach-events.repository";
import {
  LocalDraftOutreachRepository,
  SupabaseOutreachDraftRepository,
  type BrowserSupabaseDraftClient,
} from "../outreach-repository";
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

  describe("RLS permission-denied & local fallback accuracy", () => {
    const rlsError = {
      code: "42501",
      message: "new row violates row-level security policy",
    };

    function createProfileFixture(): CandidateOnboardingProfile {
      return {
        fullName: "Aarav Kulkarni",
        email: "aarav@example.edu.in",
        linkedinUrl: "",
        githubUrl: "",
        websiteUrl: "",
        education: {
          institution: "IIT Madras",
          degree: "B.Tech",
          fieldOfStudy: "Computer Science",
          graduationYear: 2027,
        },
        skills: ["TypeScript", "PostgreSQL"],
        workExperience: [],
        internships: [],
        projects: [],
        achievements: [],
        preferredRoles: ["Backend Engineer"],
        preferredIndustries: ["Fintech"],
        preferredStages: ["seed"],
        preferredLocations: ["Bengaluru"],
        cv: {
          filename: null,
          fileSizeBytes: null,
          pageCount: null,
          rawText: "",
          extractedAt: null,
        },
      };
    }

    test("SupabaseCandidateRepository reports local_draft and preserves local profile on RLS errors", async () => {
      await withMockLocalStorage(async () => {
        const mockRlsClient = {
          from: () => ({
            select: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: null,
                    error: rlsError,
                  }),
                }),
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: null,
                      error: rlsError,
                    }),
                  }),
                }),
              }),
            }),
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: null,
                  error: rlsError,
                }),
              }),
            }),
          }),
        } as unknown as BrowserSupabaseCandidateClient;

        const repo = new SupabaseCandidateRepository(() => mockRlsClient);
        const saved = await repo.saveProfile(createProfileFixture());

        assert.equal(saved.mode, "local_draft");
        assert.match(saved.notice ?? "", /Local Draft Mode only/i);
        assert.doesNotMatch(saved.notice ?? "", /^Profile saved to Supabase/i);

        const loaded = await repo.loadProfile();
        assert.equal(loaded.mode, "local_draft");
        assert.equal(loaded.profile?.email, "aarav@example.edu.in");
        assert.match(loaded.notice ?? "", /Supabase read failed/i);
      });
    });

    test("SupabaseCandidateRepository reports local_draft when Supabase returns no readable row", async () => {
      await withMockLocalStorage(async () => {
        const mockEmptySelectClient = {
          from: () => ({
            select: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: null,
                    error: null,
                  }),
                }),
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: null,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: null,
                  error: rlsError,
                }),
              }),
            }),
          }),
        } as unknown as BrowserSupabaseCandidateClient;

        const repo = new SupabaseCandidateRepository(
          () => mockEmptySelectClient
        );
        await repo.saveProfile(createProfileFixture());

        const loaded = await repo.loadProfile();
        assert.equal(loaded.mode, "local_draft");
        assert.equal(loaded.profile?.fullName, "Aarav Kulkarni");
      });
    });

    test("SupabaseOutreachDraftRepository falls back to local_draft on RLS errors across save, list, markDraftStatus, and delete", async () => {
      await withMockLocalStorage(async () => {
        const mockRlsClient = {
          from: () => ({
            select: () => ({
              order: () => ({
                limit: async () => ({
                  data: null,
                  error: rlsError,
                }),
              }),
            }),
            upsert: async () => ({ error: rlsError }),
            update: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({
                    data: null,
                    error: rlsError,
                  }),
                }),
              }),
            }),
            delete: () => ({
              eq: async () => ({ error: rlsError }),
            }),
          }),
        } as unknown as BrowserSupabaseDraftClient;

        const repo = new SupabaseOutreachDraftRepository(() => mockRlsClient);
        const saved = await repo.saveDraft({
          candidateId: CANDIDATE_UUID,
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "RLS Fallback Subject",
          body: "Grounded draft content stored locally when RLS denies anon.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "draft",
        });

        assert.equal(saved.mode, "local_draft");
        assert.match(saved.notice ?? "", /Saved in Local Draft Mode instead/i);

        const listed = await repo.listDrafts();
        assert.equal(listed.mode, "local_draft");
        assert.equal(listed.drafts.length, 1);
        assert.match(listed.notice ?? "", /Supabase drafts read failed/i);

        const statusRes = await repo.markDraftStatus(saved.draft.id, "test_sent");
        assert.equal(statusRes.mode, "local_draft");
        assert.equal(statusRes.persistedToSupabase, false);
        assert.match(
          statusRes.notice ?? "",
          /Supabase draft status update failed.*Local Draft Mode only/i
        );

        const afterMark = await repo.listDrafts();
        assert.equal(afterMark.drafts[0]?.status, "test_sent");

        const deleted = await repo.deleteDraft(saved.draft.id);
        assert.equal(deleted.mode, "local_draft");
        assert.match(deleted.notice ?? "", /Supabase delete failed/i);

        const afterDelete = await repo.listDrafts();
        assert.equal(afterDelete.drafts.length, 0);
      });
    });

    test("SupabaseOutreachEventRepository reports local_draft on RLS read and write denial", async () => {
      await withMockLocalStorage(async () => {
        const mockRlsClient = {
          from: () => ({
            insert: async () => ({ error: rlsError }),
            select: () => ({
              order: () => ({
                limit: async () => ({
                  data: null,
                  error: rlsError,
                }),
              }),
            }),
          }),
        } as unknown as BrowserSupabaseLike;

        const repo = new SupabaseOutreachEventRepository(() => mockRlsClient);
        const recorded = await repo.recordEvent({
          draftId: DRAFT_ID,
          candidateId: CANDIDATE_UUID,
          founderId: FOUNDER_ID,
          eventType: "test_send_accepted",
          status: "accepted",
          recipientEmail: "candidate.self@example.edu.in",
        });

        assert.equal(recorded.mode, "local_draft");
        assert.equal(recorded.persistedToSupabase, false);
        assert.match(recorded.notice ?? "", /Local Draft Mode only/i);

        const listed = await repo.listAllEvents();
        assert.equal(listed.mode, "local_draft");
        assert.equal(listed.events.length, 1);
        assert.match(listed.notice ?? "", /Supabase activity query failed/i);
      });
    });

    test("unauthenticated browser sessions skip Supabase REST queries and use Local Draft Mode cleanly", async () => {
      await withMockLocalStorage(async () => {
        let fromCallCount = 0;
        const mockSignedOutClient = {
          auth: {
            getSession: async () => ({ data: { session: null }, error: null }),
          },
          from: () => {
            fromCallCount += 1;
            throw new Error("Should not query PostgREST while signed out");
          },
        } as unknown as BrowserSupabaseCandidateClient &
          BrowserSupabaseDraftClient &
          BrowserSupabaseLike;

        const candRepo = new SupabaseCandidateRepository(
          () => mockSignedOutClient
        );
        const draftRepo = new SupabaseOutreachDraftRepository(
          () => mockSignedOutClient
        );
        const eventRepo = new SupabaseOutreachEventRepository(
          () => mockSignedOutClient
        );

        const savedCand = await candRepo.saveProfile(createProfileFixture());
        assert.equal(savedCand.mode, "local_draft");
        const loadedCand = await candRepo.loadProfile();
        assert.equal(loadedCand.mode, "local_draft");
        assert.equal(loadedCand.profile?.email, "aarav@example.edu.in");

        const savedDraft = await draftRepo.saveDraft({
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "Signed Out Local Draft",
          body: "Should save strictly to localStorage with zero network calls.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "draft",
        });
        assert.equal(savedDraft.mode, "local_draft");

        const draftsList = await draftRepo.listDrafts();
        assert.equal(draftsList.mode, "local_draft");
        assert.equal(draftsList.drafts.length, 1);

        const eventsList = await eventRepo.listAllEvents();
        assert.equal(eventsList.mode, "local_draft");
        assert.equal(eventsList.events.length, 1);

        assert.equal(fromCallCount, 0);
      });
    });

    test("authenticated sessions scope candidate, draft, and event persistence to auth.uid() user_id", async () => {
      await withMockLocalStorage(async () => {
        const AUTH_USER_ID = "77777777-7777-4777-8777-777777777777";
        const recordedCandidateInserts: Array<Record<string, unknown>> = [];
        const recordedDraftUpserts: Array<Record<string, unknown>> = [];
        const recordedEventInserts: Array<Record<string, unknown>> = [];
        const queriedUserFilters: Array<{ table: string; column: string; value: unknown }> = [];

        const mockAuthedClient = {
          auth: {
            getSession: async () => ({
              data: {
                session: {
                  user: { id: AUTH_USER_ID, email: "aarav@example.edu.in" },
                },
              },
              error: null,
            }),
          },
          from: (table: string) => ({
            select: () => ({
              eq: (column: string, value: unknown) => {
                queriedUserFilters.push({ table, column, value });
                return {
                  limit: () => ({
                    maybeSingle: async () => ({
                      data:
                        table === "candidates" &&
                        recordedCandidateInserts.length > 0
                          ? { id: CANDIDATE_UUID }
                          : null,
                      error: null,
                    }),
                  }),
                  order: () => ({
                    limit: async () => ({
                      data: [],
                      error: null,
                    }),
                  }),
                };
              },
            }),
            insert: (payload: Record<string, unknown>) => {
              if (table === "candidates") {
                recordedCandidateInserts.push(payload);
                return {
                  select: () => ({
                    single: async () => ({
                      data: {
                        id: CANDIDATE_UUID,
                        updated_at: "2026-12-06T12:30:00.000Z",
                      },
                      error: null,
                    }),
                  }),
                };
              }
              if (table === "outreach_events") {
                recordedEventInserts.push(payload);
                return Promise.resolve({ error: null });
              }
              return Promise.resolve({ error: null });
            },
            upsert: async (payload: Record<string, unknown>) => {
              if (table === "outreach_drafts") {
                recordedDraftUpserts.push(payload);
              }
              return { error: null };
            },
          }),
        } as unknown as BrowserSupabaseCandidateClient &
          BrowserSupabaseDraftClient &
          BrowserSupabaseLike;

        const candRepo = new SupabaseCandidateRepository(
          () => mockAuthedClient
        );
        const savedProfile = await candRepo.saveProfile(createProfileFixture());
        assert.equal(savedProfile.mode, "supabase");
        assert.equal(savedProfile.candidateId, CANDIDATE_UUID);
        assert.equal(recordedCandidateInserts[0]?.user_id, AUTH_USER_ID);

        const draftRepo = new SupabaseOutreachDraftRepository(
          () => mockAuthedClient
        );
        const savedDraft = await draftRepo.saveDraft({
          candidateId: "local-candidate",
          founderId: FOUNDER_ID,
          founderEmailId: null,
          matchId: null,
          subject: "Owner Scoped Draft",
          body: "Should resolve candidateId via user_id and persist draft + event.",
          generationMode: "manual_edited",
          tone: "professional",
          personalizationSignals: [],
          evidenceReferences: [],
          generationProvider: null,
          modelIdentifier: null,
          generatedAt: null,
          status: "draft",
        });

        assert.equal(savedDraft.mode, "supabase");
        assert.equal(savedDraft.draft.candidateId, CANDIDATE_UUID);
        assert.equal(savedDraft.draft.userId, AUTH_USER_ID);
        assert.equal(recordedDraftUpserts[0]?.user_id, AUTH_USER_ID);
        assert.equal(recordedDraftUpserts[0]?.candidate_id, CANDIDATE_UUID);
        assert.equal(recordedEventInserts[0]?.user_id, AUTH_USER_ID);
        assert.equal(recordedEventInserts[0]?.candidate_id, CANDIDATE_UUID);
        assert.ok(
          queriedUserFilters.some(
            (q) =>
              q.table === "candidates" &&
              q.column === "user_id" &&
              q.value === AUTH_USER_ID
          )
        );
      });
    });
  });
});
