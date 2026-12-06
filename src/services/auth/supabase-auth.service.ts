"use client";

import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface AuthUserSummary {
  id: string;
  email: string | null;
}

export interface AuthStateSnapshot {
  configured: boolean;
  user: AuthUserSummary | null;
  accessToken: string | null;
  error?: string | null;
}

export interface AuthActionResult {
  user: AuthUserSummary | null;
  needsEmailConfirmation?: boolean;
  error: string | null;
}

const OAUTH_NEXT_STORAGE_KEY = "reachforge_oauth_next";

const REACHFORGE_LOCAL_STORAGE_KEYS = [
  "reachforge.candidate_profile.v1",
  "reachforge.outreach_drafts.v1",
  "reachforge.outreach_events.v1",
  "reachforge.founder_email_research.v1",
] as const;

const REACHFORGE_LOCAL_STORAGE_PREFIXES = [
  "reachforge.matches_snapshot.v1.",
] as const;

export function clearReachForgeLocalStorage(): number {
  if (typeof window === "undefined") {
    return 0;
  }

  let removedCount = 0;
  try {
    for (const key of REACHFORGE_LOCAL_STORAGE_KEYS) {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removedCount += 1;
      }
    }

    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        REACHFORGE_LOCAL_STORAGE_PREFIXES.some((prefix) =>
          key.startsWith(prefix)
        )
      ) {
        keysToDelete.push(key);
      }
    }
    for (const key of keysToDelete) {
      window.localStorage.removeItem(key);
      removedCount += 1;
    }

    window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }

  return removedCount;
}

export function saveOAuthNextPath(path: string): void {
  if (typeof window === "undefined") return;
  if (
    path &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/auth/") &&
    path !== "/login"
  ) {
    try {
      window.sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, path);
    } catch {
      // Ignore sessionStorage errors in restricted contexts.
    }
  }
}

export function consumeOAuthErrorFromUrl(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const url = new URL(window.location.href);
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
  const errorMessage =
    url.searchParams.get("error_description") ??
    hashParams.get("error_description") ??
    url.searchParams.get("error") ??
    hashParams.get("error");

  if (!errorMessage) {
    return null;
  }

  for (const key of ["error", "error_code", "error_description"]) {
    url.searchParams.delete(key);
    hashParams.delete(key);
  }

  const nextHash = hashParams.toString();
  url.hash = nextHash ? `#${nextHash}` : "";
  window.history.replaceState(window.history.state, "", url.toString());

  return errorMessage;
}

export function consumeOAuthNextPath(fallback = "/dashboard"): string {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const stored = window.sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY);
    window.sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
    if (stored && stored.startsWith("/") && !stored.startsWith("//") && !stored.startsWith("/auth/")) {
      return stored;
    }
  } catch {
    // Ignore sessionStorage errors in restricted contexts.
  }

  return fallback;
}

export async function getSupabaseAuthSession(): Promise<AuthStateSnapshot> {
  if (!isSupabaseConfigured()) {
    return { configured: false, user: null, accessToken: null, error: null };
  }
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { configured: false, user: null, accessToken: null, error: null };
  }

  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) {
    return {
      configured: true,
      user: null,
      accessToken: null,
      error: error?.message ?? null,
    };
  }

  return {
    configured: true,
    user: {
      id: data.session.user.id,
      email: data.session.user.email ?? null,
    },
    accessToken: data.session.access_token,
    error: null,
  };
}

export async function signInWithSupabasePassword(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { user: null, error: "Supabase is not configured." };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { user: null, error: error.message };
  }

  return {
    user: data.user
      ? { id: data.user.id, email: data.user.email ?? null }
      : null,
    error: null,
  };
}

export async function signUpWithSupabasePassword(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { user: null, error: "Supabase is not configured." };
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });

  if (error) {
    return { user: null, error: error.message };
  }

  const hasSession = Boolean(data.session?.user);
  return {
    user: data.user
      ? { id: data.user.id, email: data.user.email ?? null }
      : null,
    needsEmailConfirmation: Boolean(data.user && !hasSession),
    error: null,
  };
}

export async function signInWithGoogleOAuth(): Promise<{ error: string | null }> {
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { error: "Supabase is not configured." };
  }

  if (typeof window !== "undefined") {
    try {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      if (currentPath && !currentPath.startsWith("/auth/")) {
        window.sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, currentPath);
      }
    } catch {
      // Ignore sessionStorage errors in restricted browser contexts.
    }
  }

  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}/auth/callback`
      : undefined;

  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: redirectTo
      ? {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        }
      : undefined,
  });

  return { error: error?.message ?? null };
}

export async function signOutFromSupabase(): Promise<{ error: string | null }> {
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { error: null };
  }
  const { error } = await client.auth.signOut();
  return { error: error?.message ?? null };
}

export function subscribeToSupabaseAuth(
  callback: (snapshot: AuthStateSnapshot) => void
): () => void {
  const client = createBrowserSupabaseClient();
  if (!client) {
    return () => {};
  }

  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((_event, session) => {
    callback({
      configured: true,
      user: session?.user
        ? { id: session.user.id, email: session.user.email ?? null }
        : null,
      accessToken: session?.access_token ?? null,
    });
  });

  return () => subscription.unsubscribe();
}
