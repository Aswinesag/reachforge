import { z } from "zod";

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional()
);

const optionalUrlString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().url().optional()
);

const optionalEmailString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().email().optional()
);

const optionalTimeoutMs = z.preprocess((value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}, z.number().int().min(1000).max(300_000).default(180_000));

const optionalSmtpPort = z.preprocess((value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}, z.number().int().min(1).max(65_535).optional());

const optionalBooleanFlag = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0" || normalized === "") {
      return false;
    }
  }
  return false;
}, z.boolean());

const optionalLlmProvider = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.enum(["ollama", "openai_compatible"]).default("ollama")
);

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: optionalUrlString.default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: optionalUrlString,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptyString,
});

export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
  REACHFORGE_TEST_RECIPIENT_EMAIL: optionalEmailString,
  REACHFORGE_LLM_PROVIDER: optionalLlmProvider,
  OLLAMA_BASE_URL: optionalUrlString.default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: optionalNonEmptyString.default("qwen2.5:7b-instruct"),
  LLM_COMPAT_BASE_URL: optionalUrlString,
  LLM_COMPAT_MODEL: optionalNonEmptyString,
  LLM_COMPAT_API_KEY: optionalNonEmptyString,
  REACHFORGE_LLM_TIMEOUT_MS: optionalTimeoutMs,
  SMTP_HOST: optionalNonEmptyString,
  SMTP_PORT: optionalSmtpPort,
  SMTP_SECURE: optionalBooleanFlag,
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASSWORD: optionalNonEmptyString,
  SMTP_FROM_EMAIL: optionalEmailString,
  SMTP_FROM_NAME: optionalNonEmptyString.default("ReachForge Test Dispatch"),
  SMTP_TIMEOUT_MS: z.preprocess((value) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value.trim());
      return Number.isFinite(parsed) ? parsed : undefined;
    }
    return undefined;
  }, z.number().int().min(1000).max(60_000).default(10_000)),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    return {
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      NEXT_PUBLIC_SUPABASE_URL: undefined,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
    };
  }

  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must only be called on the server.");
  }

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    REACHFORGE_TEST_RECIPIENT_EMAIL: process.env.REACHFORGE_TEST_RECIPIENT_EMAIL,
    REACHFORGE_LLM_PROVIDER: process.env.REACHFORGE_LLM_PROVIDER,
    OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
    OLLAMA_MODEL: process.env.OLLAMA_MODEL,
    LLM_COMPAT_BASE_URL: process.env.LLM_COMPAT_BASE_URL,
    LLM_COMPAT_MODEL: process.env.LLM_COMPAT_MODEL,
    LLM_COMPAT_API_KEY: process.env.LLM_COMPAT_API_KEY,
    REACHFORGE_LLM_TIMEOUT_MS: process.env.REACHFORGE_LLM_TIMEOUT_MS,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL,
    SMTP_FROM_NAME: process.env.SMTP_FROM_NAME,
    SMTP_TIMEOUT_MS: process.env.SMTP_TIMEOUT_MS,
  });

  if (!parsed.success) {
    return {
      SUPABASE_SERVICE_ROLE_KEY: undefined,
      REACHFORGE_TEST_RECIPIENT_EMAIL: undefined,
      REACHFORGE_LLM_PROVIDER: "ollama",
      OLLAMA_BASE_URL: "http://127.0.0.1:11434",
      OLLAMA_MODEL: "qwen2.5:7b-instruct",
      LLM_COMPAT_BASE_URL: undefined,
      LLM_COMPAT_MODEL: undefined,
      LLM_COMPAT_API_KEY: undefined,
      REACHFORGE_LLM_TIMEOUT_MS: 180_000,
      SMTP_HOST: undefined,
      SMTP_PORT: undefined,
      SMTP_SECURE: false,
      SMTP_USER: undefined,
      SMTP_PASSWORD: undefined,
      SMTP_FROM_EMAIL: undefined,
      SMTP_FROM_NAME: "ReachForge Test Dispatch",
      SMTP_TIMEOUT_MS: 10_000,
    };
  }

  return parsed.data;
}
