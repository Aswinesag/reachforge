import type { Founder, OutreachEvent, Startup } from "../../types";
import { buildOutreachEventRecord } from "./outreach-events.repository";
import {
  resolveSafeTestRecipient,
  SmtpDispatchError,
  type RawSmtpEnvInput,
  type SmtpTransportAdapter,
} from "./smtp-adapter";

export interface ControlledTestSendInput {
  draft: {
    id: string;
    candidateId: string;
    founderId: string;
    subject: string;
    body: string;
    status: string;
  };
  founder: Founder;
  startup: Startup | null;
  founderEmailAddresses: readonly string[];
  requestedRecipient?: string | null;
  rawEnv?: RawSmtpEnvInput;
  smtpAdapter: SmtpTransportAdapter;
  persistEvent?: (
    event: OutreachEvent
  ) => Promise<{ persisted: boolean; warning?: string }>;
  markDraftTestSent?: (draftId: string) => Promise<void>;
  nowFn?: () => string;
}

export interface ControlledTestSendOutcome {
  accepted: boolean;
  recipientEmail: string;
  provider: string;
  smtpMessageId: string | null;
  message: string;
  errorCode: string | null;
  events: OutreachEvent[];
  persistenceWarning: string | null;
}

/**
 * Executes a strictly controlled, single-recipient test dispatch to the
 * server-configured candidate-owned REACHFORGE_TEST_RECIPIENT_EMAIL.
 * Never dispatches to researched founder addresses and never retries SMTP
 * after acceptance even if post-send event persistence fails.
 */
export async function executeControlledTestSend(
  input: ControlledTestSendInput
): Promise<ControlledTestSendOutcome> {
  const nowFn = input.nowFn ?? (() => new Date().toISOString());
  const subject = input.draft.subject.trim();
  const body = input.draft.body.trim();

  if (!subject || !body) {
    throw new SmtpDispatchError(
      "SMTP_REJECTED",
      "Draft subject and body must both be non-empty before test dispatch."
    );
  }

  // 1. Strict server-side recipient verification before touching SMTP
  const safeRecipient = resolveSafeTestRecipient({
    rawTestRecipientEnv:
      input.rawEnv?.REACHFORGE_TEST_RECIPIENT_EMAIL ??
      process.env.REACHFORGE_TEST_RECIPIENT_EMAIL,
    requestedRecipient: input.requestedRecipient,
    founderEmailAddresses: input.founderEmailAddresses,
  });

  // 2. Verify SMTP transport readiness before sending
  if (!input.smtpAdapter.isConfigured()) {
    throw new SmtpDispatchError(
      "SMTP_NOT_CONFIGURED",
      "SMTP transport is not configured on the server. Configure SMTP_HOST, SMTP_PORT, and SMTP_FROM_EMAIL (e.g. local Mailpit)."
    );
  }

  // 3. Record test_send_requested (metadata strictly non-sensitive: no draft body or secrets)
  const requestedEvent = buildOutreachEventRecord(
    {
      draftId: input.draft.id,
      candidateId: input.draft.candidateId,
      founderId: input.founder.id,
      eventType: "test_send_requested",
      status: "pending",
      recipientEmail: safeRecipient,
      isTestSend: true,
      provider: input.smtpAdapter.providerId,
      metadata: {
        draftStatusBeforeSend: input.draft.status,
        startupName: input.startup?.name ?? null,
        founderName: input.founder.fullName,
      },
      notes: `Test dispatch requested for configured candidate recipient (${safeRecipient}).`,
      occurredAt: nowFn(),
    },
    nowFn()
  );

  let persistenceWarning: string | null = null;
  if (input.persistEvent) {
    try {
      const res = await input.persistEvent(requestedEvent);
      if (!res.persisted && res.warning) {
        persistenceWarning = res.warning;
      }
    } catch {
      persistenceWarning =
        "Activity persistence failed while recording test_send_requested.";
    }
  }

  // 4. Dispatch ONCE via SMTP adapter (never retry after acceptance)
  try {
    const smtpResult = await input.smtpAdapter.sendMail({
      to: safeRecipient,
      subject: `[ReachForge Test] ${subject}`,
      text: body,
      headers: {
        "X-ReachForge-Test-Send": "true",
        "X-ReachForge-Draft-Id": input.draft.id,
      },
    });

    const acceptedEvent = buildOutreachEventRecord(
      {
        draftId: input.draft.id,
        candidateId: input.draft.candidateId,
        founderId: input.founder.id,
        eventType: "test_send_accepted",
        status: "accepted",
        recipientEmail: safeRecipient,
        isTestSend: true,
        provider: smtpResult.providerId,
        smtpMessageId: smtpResult.smtpMessageId,
        metadata: {
          smtpResponse: smtpResult.responseText,
          draftStatusBeforeSend: input.draft.status,
        },
        notes:
          "SMTP server accepted the test message (does not confirm inbox delivery).",
        occurredAt: nowFn(),
      },
      nowFn()
    );

    if (input.persistEvent) {
      try {
        const res = await input.persistEvent(acceptedEvent);
        if (!res.persisted && res.warning) {
          persistenceWarning = res.warning;
        }
      } catch {
        persistenceWarning =
          "SMTP server accepted the message, but saving the activity event failed. No duplicate send was attempted.";
      }
    }

    if (input.markDraftTestSent) {
      try {
        await input.markDraftTestSent(input.draft.id);
      } catch {
        persistenceWarning =
          persistenceWarning ??
          "SMTP server accepted the message, but updating draft status failed. No duplicate send was attempted.";
      }
    }

    return {
      accepted: true,
      recipientEmail: safeRecipient,
      provider: smtpResult.providerId,
      smtpMessageId: smtpResult.smtpMessageId,
      message:
        "SMTP server accepted the test message (acceptance indicates server handoff, not confirmed inbox delivery).",
      errorCode: null,
      events: [requestedEvent, acceptedEvent],
      persistenceWarning,
    };
  } catch (error) {
    const smtpErr =
      error instanceof SmtpDispatchError
        ? error
        : new SmtpDispatchError(
            "SMTP_CONNECTION_ERROR",
            "SMTP dispatch failed unexpectedly."
          );

    const failedEvent = buildOutreachEventRecord(
      {
        draftId: input.draft.id,
        candidateId: input.draft.candidateId,
        founderId: input.founder.id,
        eventType: "test_send_failed",
        status: "failed",
        recipientEmail: safeRecipient,
        isTestSend: true,
        provider: input.smtpAdapter.providerId,
        errorCode: smtpErr.code,
        errorMessage: smtpErr.message,
        metadata: {
          draftStatusBeforeSend: input.draft.status,
        },
        notes: "SMTP dispatch attempt failed.",
        occurredAt: nowFn(),
      },
      nowFn()
    );

    if (input.persistEvent) {
      try {
        await input.persistEvent(failedEvent);
      } catch {
        persistenceWarning =
          persistenceWarning ??
          "SMTP dispatch failed and persisting the failure event also failed.";
      }
    }

    return {
      accepted: false,
      recipientEmail: safeRecipient,
      provider: input.smtpAdapter.providerId,
      smtpMessageId: null,
      message: smtpErr.message,
      errorCode: smtpErr.code,
      events: [requestedEvent, failedEvent],
      persistenceWarning,
    };
  }
}
