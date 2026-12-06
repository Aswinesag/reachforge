import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { getPublicSmtpStatus } from "@/services/outreach/smtp-adapter";

export async function GET() {
  const publicEnv = getPublicEnv();
  const smtpStatus = getPublicSmtpStatus();

  return NextResponse.json({
    service: "reachforge",
    status: "ok",
    appUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    integrations: {
      supabasePublicConfigured: isSupabaseConfigured(),
      supabaseAdminConfigured: isSupabaseAdminConfigured(),
      testDispatchConfigured: smtpStatus.configured,
    },
  });
}
