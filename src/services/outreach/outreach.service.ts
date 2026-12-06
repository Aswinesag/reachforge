import { isAllowedTestRecipient } from "@/lib/email";
import type {
  Candidate,
  DraftGenerationMode,
  Founder,
  FounderMatch,
  OutreachDraft,
  OutreachEvent,
  Startup,
} from "@/types";

export interface GenerateDraftInput {
  candidate: Candidate;
  startup: Startup;
  founder: Founder;
  match?: FounderMatch;
  mode?: DraftGenerationMode;
}

export interface OutreachDraftOutput {
  subject: string;
  body: string;
  mode: DraftGenerationMode;
}

export interface EmailDraftGenerator {
  readonly id: string;
  generateDraft(input: GenerateDraftInput): OutreachDraftOutput;
}

export interface TestSendInput {
  draft: OutreachDraft;
  candidateEmail: string;
  recipientEmail: string;
}

export class OutreachSafetyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutreachSafetyError";
  }
}

/**
 * Enforces the safety boundary that test emails may never be dispatched to real founders.
 */
export function assertSafeTestRecipient(
  recipientEmail: string,
  candidateEmail: string
): void {
  if (!isAllowedTestRecipient(recipientEmail, candidateEmail)) {
    throw new OutreachSafetyError(
      "Test sending is restricted strictly to the candidate's own verified email address."
    );
  }
}

export interface OutreachService {
  saveDraft(draft: OutreachDraft): Promise<OutreachDraft>;
  logEvent(event: OutreachEvent): Promise<OutreachEvent>;
  sendTestEmail(input: TestSendInput): Promise<OutreachEvent>;
}

export * from "./context-builder";
export * from "./email-generation.service";
export * from "./outreach-events.repository";
export * from "./outreach-repository";
export * from "./outreach-schemas";
export * from "./prompt-builder";
export * from "./response-validator";
