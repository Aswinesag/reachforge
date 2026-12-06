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
