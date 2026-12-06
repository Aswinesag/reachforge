import { getPublicEnv, getServerEnv } from "@/lib/env";

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const env = getPublicEnv();

  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

export function isSupabaseAdminConfigured(): boolean {
  if (typeof window !== "undefined") {
    return false;
  }

  const publicConfig = getSupabasePublicConfig();
  const serverEnv = getServerEnv();

  return Boolean(publicConfig && serverEnv.SUPABASE_SERVICE_ROLE_KEY);
}
