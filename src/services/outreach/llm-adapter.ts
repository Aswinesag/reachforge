import { getServerEnv } from "../../lib/env";
import type { LlmProviderId } from "../../types/database";
import type { LlmProviderPublicStatus } from "./outreach-schemas";
import type { RenderedGenerationPrompt } from "./prompt-builder";

export type LlmAdapterErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_UNAVAILABLE"
  | "MODEL_TIMEOUT"
  | "UPSTREAM_ERROR";

export class LlmAdapterError extends Error {
  readonly code: LlmAdapterErrorCode;
  readonly provider: LlmProviderId;
  readonly setupHint: string | null;

  constructor(
    code: LlmAdapterErrorCode,
    provider: LlmProviderId,
    message: string,
    setupHint: string | null = null
  ) {
    super(message);
    this.name = "LlmAdapterError";
    this.code = code;
    this.provider = provider;
    this.setupHint = setupHint;
  }
}

export interface LlmRawGenerationResponse {
  rawText: string;
  provider: LlmProviderId;
  modelIdentifier: string;
}

export interface LlmProviderAdapter {
  readonly providerId: LlmProviderId;
  readonly modelId: string;
  isConfigured(): boolean;
  checkStatus(): Promise<LlmProviderPublicStatus>;
  generate(prompt: RenderedGenerationPrompt): Promise<LlmRawGenerationResponse>;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>;

const STATUS_TIMEOUT_MS = 2500;

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function isLoopbackUrl(rawUrl: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "127.0.0.1" ||
      host === "localhost" ||
      host === "::1" ||
      host === "[::1]"
    );
  } catch {
    return false;
  }
}

function isHostedServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof error === "object" &&
      error !== null &&
      "name" in error &&
      (error as { name?: unknown }).name === "AbortError")
  );
}

async function fetchWithTimeout(
  fetchFn: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function modelMatchesTagList(targetModel: string, installedNames: string[]): boolean {
  const normalizedTarget = targetModel.trim().toLowerCase();
  return installedNames.some((name) => {
    const candidate = name.trim().toLowerCase();
    return (
      candidate === normalizedTarget ||
      candidate === `${normalizedTarget}:latest` ||
      (!normalizedTarget.includes(":") && candidate.startsWith(`${normalizedTarget}:`))
    );
  });
}

export interface OllamaAdapterConfig {
  baseUrl?: string;
  modelId?: string;
  timeoutMs?: number;
  fetchFn?: FetchLike;
}

/**
 * Primary open-weight local inference adapter backed by Ollama (/api/tags and /api/chat).
 * Defaults cleanly to localhost Ollama with configurable open-weight instruct models such as Qwen.
 */
export class OllamaLlmAdapter implements LlmProviderAdapter {
  readonly providerId = "ollama" as const;
  readonly modelId: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(config: OllamaAdapterConfig = {}) {
    this.baseUrl = normalizeBaseUrl(
      config.baseUrl ?? "http://127.0.0.1:11434"
    );
    this.modelId = config.modelId?.trim() || "qwen2.5:7b-instruct";
    this.timeoutMs = config.timeoutMs ?? 180_000;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    if (!this.baseUrl || !this.modelId) return false;
    if (isHostedServerlessRuntime() && isLoopbackUrl(this.baseUrl)) {
      return false;
    }
    return true;
  }

  async checkStatus(): Promise<LlmProviderPublicStatus> {
    if (isHostedServerlessRuntime() && isLoopbackUrl(this.baseUrl)) {
      return {
        provider: this.providerId,
        label: "Ollama (Local Open-Weight Inference)",
        configured: false,
        available: false,
        model: this.modelId,
        message:
          "Default localhost Ollama is unavailable on hosted serverless deployments. Manual draft creation remains active.",
        setupHint:
          "Configure a reachable OpenAI-compatible remote endpoint (REACHFORGE_LLM_PROVIDER=openai_compatible, LLM_COMPAT_BASE_URL, LLM_COMPAT_MODEL) or run ReachForge locally with Ollama.",
      };
    }

    const setupHint = `Start local Ollama ("ollama serve") and ensure model "${this.modelId}" is pulled ("ollama pull ${this.modelId}").`;

    try {
      const response = await fetchWithTimeout(
        this.fetchFn,
        `${this.baseUrl}/api/tags`,
        { method: "GET" },
        STATUS_TIMEOUT_MS
      );

      if (!response.ok) {
        return {
          provider: this.providerId,
          label: "Ollama (Local Open-Weight Inference)",
          configured: true,
          available: false,
          model: this.modelId,
          message: `Ollama responded with HTTP ${response.status}.`,
          setupHint,
        };
      }

      const payload = (await response.json()) as {
        models?: Array<{ name?: string }>;
      };
      const installed = (payload.models ?? [])
        .map((m) => m.name)
        .filter((name): name is string => typeof name === "string");

      if (installed.length > 0 && !modelMatchesTagList(this.modelId, installed)) {
        return {
          provider: this.providerId,
          label: "Ollama (Local Open-Weight Inference)",
          configured: true,
          available: false,
          model: this.modelId,
          message: `Ollama is running, but configured model "${this.modelId}" is not installed locally.`,
          setupHint: `Run "ollama pull ${this.modelId}" or set OLLAMA_MODEL to an installed model (${installed.slice(0, 3).join(", ")}).`,
        };
      }

      return {
        provider: this.providerId,
        label: "Ollama (Local Open-Weight Inference)",
        configured: true,
        available: true,
        model: this.modelId,
        message: `Local Ollama ready with model "${this.modelId}".`,
        setupHint: null,
      };
    } catch (error) {
      const reason = isAbortError(error)
        ? "Timed out connecting to local Ollama."
        : "Local Ollama service is not reachable.";
      return {
        provider: this.providerId,
        label: "Ollama (Local Open-Weight Inference)",
        configured: true,
        available: false,
        model: this.modelId,
        message: `${reason} You can still create and save manual drafts below.`,
        setupHint,
      };
    }
  }

  async generate(
    prompt: RenderedGenerationPrompt
  ): Promise<LlmRawGenerationResponse> {
    if (isHostedServerlessRuntime() && isLoopbackUrl(this.baseUrl)) {
      throw new LlmAdapterError(
        "PROVIDER_NOT_CONFIGURED",
        this.providerId,
        "Default localhost Ollama cannot be reached from a deployed serverless environment.",
        "Configure REACHFORGE_LLM_PROVIDER=openai_compatible with LLM_COMPAT_BASE_URL and LLM_COMPAT_MODEL, or compose drafts manually."
      );
    }

    const setupHint = `Ensure Ollama is running ("ollama serve") and model "${this.modelId}" is pulled ("ollama pull ${this.modelId}").`;

    let response: Response;
    try {
      response = await fetchWithTimeout(
        this.fetchFn,
        `${this.baseUrl}/api/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.modelId,
            stream: false,
            keep_alive: "10m",
            format: "json",
            options: {
              temperature: 0.35,
              num_ctx: 3072,
              num_predict: 550,
            },
            messages: [
              { role: "system", content: prompt.systemPrompt },
              { role: "user", content: prompt.userPrompt },
            ],
          }),
        },
        this.timeoutMs
      );
    } catch (error) {
      if (isAbortError(error)) {
        throw new LlmAdapterError(
          "MODEL_TIMEOUT",
          this.providerId,
          `Ollama timed out after ${Math.round(this.timeoutMs / 1000)}s while generating with "${this.modelId}".`,
          `Local model generation exceeded ${Math.round(this.timeoutMs / 1000)}s (often due to cold model loading or CPU inference). Try generating again, increase REACHFORGE_LLM_TIMEOUT_MS in .env.local, or compose a manual draft.`
        );
      }
      throw new LlmAdapterError(
        "PROVIDER_UNAVAILABLE",
        this.providerId,
        "Could not connect to local Ollama inference service. Check that Ollama is running or author a manual draft.",
        setupHint
      );
    }

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson.error) detail = errJson.error;
      } catch {
        // Ignore parse failures on upstream error bodies
      }
      throw new LlmAdapterError(
        response.status === 404 ? "PROVIDER_UNAVAILABLE" : "UPSTREAM_ERROR",
        this.providerId,
        `Ollama inference failed (${detail}).`,
        setupHint
      );
    }

    const payload = (await response.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const rawText = payload.message?.content ?? payload.response ?? "";

    return {
      rawText,
      provider: this.providerId,
      modelIdentifier: this.modelId,
    };
  }
}

export interface OpenAiCompatibleAdapterConfig {
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchFn?: FetchLike;
}

/**
 * Secondary provider-independent adapter for any OpenAI-compatible open-weight
 * inference runtime (e.g., vLLM, llama.cpp server, LM Studio, or local gateway).
 */
function isGptOssModel(modelId: string): boolean {
  return /gpt-oss/i.test(modelId);
}

export class OpenAiCompatibleLlmAdapter implements LlmProviderAdapter {
  readonly providerId = "openai_compatible" as const;
  readonly modelId: string;
  private readonly baseUrl: string | null;
  private readonly apiKey: string | null;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(config: OpenAiCompatibleAdapterConfig = {}) {
    this.baseUrl = config.baseUrl ? normalizeBaseUrl(config.baseUrl) : null;
    this.modelId = config.modelId?.trim() || "";
    this.apiKey = config.apiKey?.trim() || null;
    this.timeoutMs = config.timeoutMs ?? 30_000;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    if (!this.baseUrl || !this.modelId) return false;
    if (isHostedServerlessRuntime() && isLoopbackUrl(this.baseUrl)) {
      return false;
    }
    return true;
  }

  private buildEndpoint(pathSuffix: string): string {
    if (!this.baseUrl) return "";
    if (this.baseUrl.endsWith("/v1")) {
      return `${this.baseUrl}${pathSuffix}`;
    }
    return `${this.baseUrl}/v1${pathSuffix}`;
  }

  async checkStatus(): Promise<LlmProviderPublicStatus> {
    const setupHint =
      "Set server-side LLM_COMPAT_BASE_URL and LLM_COMPAT_MODEL (and optional LLM_COMPAT_API_KEY) in .env.local.";

    if (!this.isConfigured()) {
      return {
        provider: this.providerId,
        label: "OpenAI-Compatible Runtime (vLLM / llama.cpp / LM Studio)",
        configured: false,
        available: false,
        model: this.modelId || null,
        message: "Compatible open-weight provider is not configured on this server.",
        setupHint,
      };
    }

    const headers: Record<string, string> = {};
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    try {
      const response = await fetchWithTimeout(
        this.fetchFn,
        this.buildEndpoint("/models"),
        { method: "GET", headers },
        STATUS_TIMEOUT_MS
      );

      if (!response.ok) {
        return {
          provider: this.providerId,
          label: "OpenAI-Compatible Runtime (vLLM / llama.cpp / LM Studio)",
          configured: true,
          available: false,
          model: this.modelId,
          message: `Compatible runtime responded with HTTP ${response.status}.`,
          setupHint,
        };
      }

      return {
        provider: this.providerId,
        label: "OpenAI-Compatible Runtime (vLLM / llama.cpp / LM Studio)",
        configured: true,
        available: true,
        model: this.modelId,
        message: `Compatible runtime ready with model "${this.modelId}".`,
        setupHint: null,
      };
    } catch (error) {
      return {
        provider: this.providerId,
        label: "OpenAI-Compatible Runtime (vLLM / llama.cpp / LM Studio)",
        configured: true,
        available: false,
        model: this.modelId,
        message: isAbortError(error)
          ? "Timed out reaching compatible model endpoint."
          : "Compatible model endpoint is not reachable.",
        setupHint,
      };
    }
  }

  async generate(
    prompt: RenderedGenerationPrompt
  ): Promise<LlmRawGenerationResponse> {
    if (!this.isConfigured()) {
      throw new LlmAdapterError(
        "PROVIDER_NOT_CONFIGURED",
        this.providerId,
        "Compatible LLM provider is not configured on the server.",
        "Configure LLM_COMPAT_BASE_URL and LLM_COMPAT_MODEL in .env.local, or switch to Ollama."
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    const isGptOss = isGptOssModel(this.modelId);
    const requestBody: Record<string, unknown> = {
      model: this.modelId,
      temperature: 0.35,
      messages: [
        { role: "system", content: prompt.systemPrompt },
        { role: "user", content: prompt.userPrompt },
      ],
    };

    if (isGptOss) {
      // Reasoning models share completion budget between reasoning and final content.
      requestBody.max_completion_tokens = 2048;
      requestBody.reasoning_effort = "low";
      requestBody.include_reasoning = false;
    } else {
      requestBody.max_tokens = 900;
    }

    let response: Response;
    try {
      response = await fetchWithTimeout(
        this.fetchFn,
        this.buildEndpoint("/chat/completions"),
        {
          method: "POST",
          headers,
          body: JSON.stringify(requestBody),
        },
        this.timeoutMs
      );
    } catch (error) {
      if (isAbortError(error)) {
        throw new LlmAdapterError(
          "MODEL_TIMEOUT",
          this.providerId,
          `Compatible provider timed out after ${Math.round(this.timeoutMs / 1000)}s.`,
          "Retry with a shorter profile or check your local runtime load."
        );
      }
      throw new LlmAdapterError(
        "PROVIDER_UNAVAILABLE",
        this.providerId,
        "Compatible model endpoint is unreachable.",
        "Verify that your local OpenAI-compatible server is running."
      );
    }

    if (!response.ok) {
      throw new LlmAdapterError(
        "UPSTREAM_ERROR",
        this.providerId,
        `Compatible model server returned HTTP ${response.status}.`,
        "Verify the configured model identifier on your compatible server."
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        finish_reason?: string | null;
        message?: { content?: string | null };
      }>;
    };
    const firstChoice = payload.choices?.[0];
    const finishReason = firstChoice?.finish_reason ?? null;
    const rawText =
      typeof firstChoice?.message?.content === "string"
        ? firstChoice.message.content
        : "";

    if (rawText.trim().length === 0) {
      const reasonDetail =
        finishReason === "length"
          ? `Model "${this.modelId}" reached the completion token limit before producing final email content (finish_reason: length).`
          : `Model "${this.modelId}" returned empty message content${finishReason ? ` (finish_reason: ${finishReason})` : ""}.`;
      throw new LlmAdapterError(
        "UPSTREAM_ERROR",
        this.providerId,
        reasonDetail,
        "Retry generation or compose a manual draft below."
      );
    }

    return {
      rawText,
      provider: this.providerId,
      modelIdentifier: this.modelId,
    };
  }
}

export function getConfiguredLlmAdapter(
  providerOverride?: LlmProviderId
): LlmProviderAdapter {
  const env = getServerEnv();
  const activeProvider = providerOverride ?? env.REACHFORGE_LLM_PROVIDER;

  if (activeProvider === "openai_compatible") {
    return new OpenAiCompatibleLlmAdapter({
      baseUrl: env.LLM_COMPAT_BASE_URL,
      modelId: env.LLM_COMPAT_MODEL,
      apiKey: env.LLM_COMPAT_API_KEY,
      timeoutMs: env.REACHFORGE_LLM_TIMEOUT_MS,
    });
  }

  return new OllamaLlmAdapter({
    baseUrl: env.OLLAMA_BASE_URL,
    modelId: env.OLLAMA_MODEL,
    timeoutMs: env.REACHFORGE_LLM_TIMEOUT_MS,
  });
}

export async function listLlmProviderStatuses(): Promise<{
  defaultProvider: LlmProviderId;
  providers: LlmProviderPublicStatus[];
}> {
  const env = getServerEnv();
  const ollama = getConfiguredLlmAdapter("ollama");
  const compat = getConfiguredLlmAdapter("openai_compatible");
  const [ollamaStatus, compatStatus] = await Promise.all([
    ollama.checkStatus(),
    compat.checkStatus(),
  ]);

  return {
    defaultProvider: env.REACHFORGE_LLM_PROVIDER,
    providers: [ollamaStatus, compatStatus],
  };
}
