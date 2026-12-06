import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  const publicEnv = getPublicEnv();

  return NextResponse.json({
    service: "reachforge",
    phase: 1,
    status: "ok",
    appUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    integrations: {
      supabasePublicConfigured: isSupabaseConfigured(),
      supabaseAdminConfigured: isSupabaseAdminConfigured(),
    },
  });
}
