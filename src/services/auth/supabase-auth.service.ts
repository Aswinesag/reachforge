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
}

export interface AuthActionResult {
  user: AuthUserSummary | null;
  needsEmailConfirmation?: boolean;
  error: string | null;
}

export async function getSupabaseAuthSession(): Promise<AuthStateSnapshot> {
  if (!isSupabaseConfigured()) {
    return { configured: false, user: null, accessToken: null };
  }
  const client = createBrowserSupabaseClient();
  if (!client) {
    return { configured: false, user: null, accessToken: null };
  }

  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) {
    return { configured: true, user: null, accessToken: null };
  }

  return {
    configured: true,
    user: {
      id: data.session.user.id,
      email: data.session.user.email ?? null,
    },
    accessToken: data.session.access_token,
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
