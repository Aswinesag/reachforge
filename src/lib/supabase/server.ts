import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import { getSupabasePublicConfig } from "./config";

export class SupabaseNotConfiguredError extends Error {
  constructor(message = "Supabase credentials are not configured in environment variables.") {
    super(message);
    this.name = "SupabaseNotConfiguredError";
  }
}

/**
 * Creates a stateless server-side Supabase client using the public anon key.
 * Returns null when credentials are not yet configured.
 */
export function createServerSupabaseClient(): SupabaseClient<Database> | null {
  if (typeof window !== "undefined") {
    throw new Error("createServerSupabaseClient() must only be called on the server.");
  }

  const config = getSupabasePublicConfig();
  if (!config) {
    return null;
  }

  return createClient<Database>(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Creates a privileged server-side Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Returns null if public or service-role credentials are missing.
 */
export function createAdminSupabaseClient(): SupabaseClient<Database> | null {
  if (typeof window !== "undefined") {
    throw new Error("createAdminSupabaseClient() must only be called on the server.");
  }

  const config = getSupabasePublicConfig();
  const serverEnv = getServerEnv();

  if (!config || !serverEnv.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  return createClient<Database>(config.url, serverEnv.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Strict accessor for server handlers that require an active Supabase connection.
 */
export function requireServerSupabaseClient(): SupabaseClient<Database> {
  const client = createServerSupabaseClient();
  if (!client) {
    throw new SupabaseNotConfiguredError();
  }
  return client;
}
