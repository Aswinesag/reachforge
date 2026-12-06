import nodemailer from "nodemailer";
import { z } from "zod";
import { isValidEmailSyntax } from "../../lib/email";
import type { SmtpPublicStatus } from "./outreach-schemas";

export type SmtpDispatchErrorCode =
  | "TEST_RECIPIENT_MISSING"
  | "TEST_RECIPIENT_INVALID"
  | "RECIPIENT_MISMATCH"
  | "FOUNDER_RECIPIENT_FORBIDDEN"
  | "SMTP_NOT_CONFIGURED"
  | "SMTP_CONFIG_INVALID"
  | "SMTP_CONNECTION_ERROR"
  | "SMTP_AUTH_FAILED"
  | "SMTP_REJECTED"
  | "SMTP_TIMEOUT";

export class SmtpDispatchError extends Error {
  readonly code: SmtpDispatchErrorCode;

  constructor(code: SmtpDispatchErrorCode, message: string) {
    super(message);
    this.name = "SmtpDispatchError";
    this.code = code;
  }
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  fromEmail: string;
  fromName: string;
  timeoutMs: number;
}

export interface SmtpSendRequest {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface SmtpSendResult {
  providerId: string;
  accepted: boolean;
  smtpMessageId: string | null;
  responseText: string | null;
}

export interface SmtpTransporterLike {
  sendMail(mailOptions: {
    from: string;
    to: string;
    subject: string;
    text: string;
    replyTo?: string;
    headers?: Record<string, string>;
  }): Promise<{
    messageId?: string;
    accepted?: Array<string | { address?: string }>;
    rejected?: Array<string | { address?: string }>;
    response?: string;
  }>;
  close?: () => void;
}

export type SmtpTransporterFactory = (config: SmtpConfig) => SmtpTransporterLike;

export interface SmtpTransportAdapter {
  readonly providerId: string;
  isConfigured(): boolean;
  sendMail(request: SmtpSendRequest): Promise<SmtpSendResult>;
}

const strictEmailSchema = z.string().trim().email();

export interface RawSmtpEnvInput {
  [key: string]: string | undefined;
  REACHFORGE_TEST_RECIPIENT_EMAIL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  SMTP_FROM_EMAIL?: string;
  SMTP_FROM_NAME?: string;
  SMTP_TIMEOUT_MS?: string;
}

/**
 * Redacts potential secrets, credentials, and URL userinfo from error strings
 * before surfacing any diagnostic to API callers or UI timelines.
 */
export function sanitizeSmtpErrorMessage(
  rawMessage: string,
  secrets: readonly (string | undefined)[] = []
): string {
  let clean = rawMessage
    .replace(/(?:smtp|smtps|https?):\/\/[^\s@]+@/gi, "[redacted-credentials]@")
    .replace(/\b(?:auth|login|password|pass|token)\s*[:=]\s*\S+/gi, "[redacted]")
    .replace(/[\r\n]+/g, " ")
    .trim();

  for (const secret of secrets) {
    if (secret && secret.trim().length >= 3) {
      clean = clean.split(secret).join("[redacted]");
    }
  }

  return clean.slice(0, 260) || "SMTP dispatch error.";
}

export function resolveSafeTestRecipient(input: {
  rawTestRecipientEnv: string | undefined;
  requestedRecipient?: string | null;
  founderEmailAddresses?: readonly string[];
}): string {
  const raw = input.rawTestRecipientEnv?.trim() ?? "";
  if (!raw) {
    throw new SmtpDispatchError(
      "TEST_RECIPIENT_MISSING",
      "REACHFORGE_TEST_RECIPIENT_EMAIL is not configured on the server. Test sending is blocked."
    );
  }

  if (!strictEmailSchema.safeParse(raw).success || !isValidEmailSyntax(raw)) {
    throw new SmtpDispatchError(
      "TEST_RECIPIENT_INVALID",
      "REACHFORGE_TEST_RECIPIENT_EMAIL is not a valid email address. Test sending is blocked."
    );
  }

  const configuredNormalized = raw.toLowerCase();

  if (input.requestedRecipient && input.requestedRecipient.trim() !== "") {
    const requestedNormalized = input.requestedRecipient.trim().toLowerCase();
    if (requestedNormalized !== configuredNormalized) {
      throw new SmtpDispatchError(
        "RECIPIENT_MISMATCH",
        "Requested recipient differs from the server-configured REACHFORGE_TEST_RECIPIENT_EMAIL. Alternate recipients are strictly rejected."
      );
    }
  }

  const founderNormalizedSet = new Set(
    (input.founderEmailAddresses ?? []).map((addr) => addr.trim().toLowerCase())
  );
  if (founderNormalizedSet.has(configuredNormalized)) {
    throw new SmtpDispatchError(
      "FOUNDER_RECIPIENT_FORBIDDEN",
      "Configured test recipient matches a researched founder email address. Dispatch to founder addresses is prohibited."
    );
  }

  return configuredNormalized;
}

export interface ValidatedEnvResult {
  recipientEmail: string | null;
  recipientError: string | null;
  smtpConfig: SmtpConfig | null;
  smtpError: string | null;
}

export function validateSmtpAndRecipientEnv(
  rawEnv: RawSmtpEnvInput = process.env
): ValidatedEnvResult {
  let recipientEmail: string | null = null;
  let recipientError: string | null = null;

  try {
    recipientEmail = resolveSafeTestRecipient({
      rawTestRecipientEnv: rawEnv.REACHFORGE_TEST_RECIPIENT_EMAIL,
    });
  } catch (err) {
    recipientError =
      err instanceof Error ? err.message : "Invalid test recipient config.";
  }

  const host = rawEnv.SMTP_HOST?.trim() ?? "";
  const portRaw = rawEnv.SMTP_PORT?.trim() ?? "";
  const secureRaw = rawEnv.SMTP_SECURE?.trim().toLowerCase() ?? "false";
  const user = rawEnv.SMTP_USER?.trim() || undefined;
  const password = rawEnv.SMTP_PASSWORD?.trim() || undefined;
  const fromEmail = rawEnv.SMTP_FROM_EMAIL?.trim() ?? "";
  const fromName =
    rawEnv.SMTP_FROM_NAME?.trim() || "ReachForge Test Dispatch";
  const timeoutRaw = rawEnv.SMTP_TIMEOUT_MS?.trim() ?? "";

  if (!host || !portRaw || !fromEmail) {
    const missing: string[] = [];
    if (!host) missing.push("SMTP_HOST");
    if (!portRaw) missing.push("SMTP_PORT");
    if (!fromEmail) missing.push("SMTP_FROM_EMAIL");
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError: `Missing required SMTP configuration: ${missing.join(", ")}.`,
    };
  }

  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError: "SMTP_PORT must be a valid TCP port (1–65535).",
    };
  }

  if (
    !strictEmailSchema.safeParse(fromEmail).success ||
    !isValidEmailSyntax(fromEmail)
  ) {
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError: "SMTP_FROM_EMAIL must be a valid email address.",
    };
  }

  if (secureRaw !== "true" && secureRaw !== "false" && secureRaw !== "") {
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError: 'SMTP_SECURE must be "true" or "false".',
    };
  }

  if ((user && !password) || (!user && password)) {
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError:
        "SMTP_USER and SMTP_PASSWORD must either both be set or both omitted (for unauthenticated local Mailpit).",
    };
  }

  const timeoutMs = timeoutRaw ? Number(timeoutRaw) : 10_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60_000) {
    return {
      recipientEmail,
      recipientError,
      smtpConfig: null,
      smtpError: "SMTP_TIMEOUT_MS must be an integer between 1000 and 60000.",
    };
  }

  return {
    recipientEmail,
    recipientError,
    smtpConfig: {
      host,
      port,
      secure: secureRaw === "true",
      user,
      password,
      fromEmail: fromEmail.toLowerCase(),
      fromName,
      timeoutMs,
    },
    smtpError: null,
  };
}

export function getPublicSmtpStatus(
  rawEnv: RawSmtpEnvInput = process.env
): SmtpPublicStatus {
  const validated = validateSmtpAndRecipientEnv(rawEnv);
  const hostLower = validated.smtpConfig?.host.toLowerCase() ?? "";
  const isLocalSmtp =
    hostLower === "127.0.0.1" ||
    hostLower === "localhost" ||
    hostLower === "mailpit";

  return {
    configured: Boolean(validated.recipientEmail && validated.smtpConfig),
    recipientConfigured: Boolean(validated.recipientEmail),
    testRecipientEmail: validated.recipientEmail,
    recipientError: validated.recipientError,
    smtpConfigured: Boolean(validated.smtpConfig),
    smtpError: validated.smtpError,
    isLocalSmtp,
    mailpitWebUrl: "http://localhost:8025",
  };
}

export class NodemailerSmtpAdapter implements SmtpTransportAdapter {
  readonly providerId = "nodemailer_smtp";
  private readonly config: SmtpConfig | null;
  private readonly configError: string | null;
  private readonly transporterFactory: SmtpTransporterFactory;

  constructor(options?: {
    config?: SmtpConfig | null;
    configError?: string | null;
    transporterFactory?: SmtpTransporterFactory;
  }) {
    if (options && "config" in options) {
      this.config = options.config ?? null;
      this.configError = options.configError ?? null;
    } else {
      const envChecked = validateSmtpAndRecipientEnv(process.env);
      this.config = envChecked.smtpConfig;
      this.configError = envChecked.smtpError;
    }

    this.transporterFactory =
      options?.transporterFactory ??
      ((cfg) =>
        nodemailer.createTransport({
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          auth:
            cfg.user && cfg.password
              ? { user: cfg.user, pass: cfg.password }
              : undefined,
          connectionTimeout: cfg.timeoutMs,
          greetingTimeout: cfg.timeoutMs,
          socketTimeout: cfg.timeoutMs,
        }));
  }

  isConfigured(): boolean {
    return Boolean(this.config && !this.configError);
  }

  async sendMail(request: SmtpSendRequest): Promise<SmtpSendResult> {
    if (!this.config || this.configError) {
      throw new SmtpDispatchError(
        this.configError?.includes("Missing")
          ? "SMTP_NOT_CONFIGURED"
          : "SMTP_CONFIG_INVALID",
        this.configError ?? "SMTP transport is not configured."
      );
    }

    const cfg = this.config;
    const transporter = this.transporterFactory(cfg);
    const formattedFrom = cfg.fromName
      ? `"${cfg.fromName.replace(/"/g, "")}" <${cfg.fromEmail}>`
      : cfg.fromEmail;

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const info = await Promise.race([
        transporter.sendMail({
          from: formattedFrom,
          to: request.to,
          subject: request.subject,
          text: request.text,
          replyTo: request.replyTo,
          headers: request.headers,
        }),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            reject(
              new SmtpDispatchError(
                "SMTP_TIMEOUT",
                `SMTP send timed out after ${Math.round(cfg.timeoutMs / 1000)}s.`
              )
            );
          }, cfg.timeoutMs);
        }),
      ]);

      const rejectedCount = info.rejected?.length ?? 0;
      const acceptedCount = info.accepted?.length ?? 0;
      if (rejectedCount > 0 && acceptedCount === 0) {
        throw new SmtpDispatchError(
          "SMTP_REJECTED",
          "SMTP server rejected the configured test recipient address."
        );
      }

      return {
        providerId: this.providerId,
        accepted: true,
        smtpMessageId: info.messageId ?? null,
        responseText: info.response
          ? sanitizeSmtpErrorMessage(info.response, [cfg.user, cfg.password])
          : null,
      };
    } catch (error) {
      if (error instanceof SmtpDispatchError) {
        throw error;
      }

      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code ?? "").toUpperCase()
          : "";
      const responseCode =
        typeof error === "object" && error !== null && "responseCode" in error
          ? Number((error as { responseCode?: unknown }).responseCode ?? 0)
          : 0;
      const rawMessage =
        error instanceof Error ? error.message : "SMTP dispatch failed.";
      const sanitized = sanitizeSmtpErrorMessage(rawMessage, [
        cfg.user,
        cfg.password,
      ]);

      if (
        code === "ETIMEDOUT" ||
        code === "ESOCKETTIMEDOUT" ||
        /timed?\s*out/i.test(rawMessage)
      ) {
        throw new SmtpDispatchError(
          "SMTP_TIMEOUT",
          `SMTP connection timed out: ${sanitized}`
        );
      }

      if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
        throw new SmtpDispatchError(
          "SMTP_AUTH_FAILED",
          `SMTP authentication failed (${sanitized}). Verify SMTP_USER / SMTP_PASSWORD.`
        );
      }

      if (
        code === "EENVELOPE" ||
        (responseCode >= 500 && responseCode < 600)
      ) {
        throw new SmtpDispatchError(
          "SMTP_REJECTED",
          `SMTP server rejected the test message (${sanitized}).`
        );
      }

      throw new SmtpDispatchError(
        "SMTP_CONNECTION_ERROR",
        `Unable to reach SMTP server (${sanitized}).`
      );
    } finally {
      if (timer) clearTimeout(timer);
      transporter.close?.();
    }
  }
}
