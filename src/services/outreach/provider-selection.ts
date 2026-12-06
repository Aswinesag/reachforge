import type { LlmProviderId } from "../../types/database";

/**
 * Preserves an explicit user provider choice across status refreshes while
 * adopting the server-configured default when no manual selection exists yet.
 */
export function resolveProviderSelectionOnStatusLoad(
  previous: LlmProviderId | null,
  serverDefault: LlmProviderId
): LlmProviderId {
  return previous ?? serverDefault;
}

/**
 * Resolves the effective non-null provider for UI controls and generation calls.
 */
export function getEffectiveProvider(
  selectedProvider: LlmProviderId | null,
  defaultProvider: LlmProviderId
): LlmProviderId {
  return selectedProvider ?? defaultProvider;
}
