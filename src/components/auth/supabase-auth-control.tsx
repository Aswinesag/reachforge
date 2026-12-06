"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, LogOut, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getSupabaseAuthSession,
  saveOAuthNextPath,
  signOutFromSupabase,
  subscribeToSupabaseAuth,
  type AuthUserSummary,
} from "@/services/auth/supabase-auth.service";

interface SupabaseAuthControlProps {
  supabaseConfigured: boolean;
}

export function SupabaseAuthControl({
  supabaseConfigured,
}: SupabaseAuthControlProps) {
  const pathname = usePathname();
  const [user, setUser] = React.useState<AuthUserSummary | null>(null);

  React.useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;

    getSupabaseAuthSession().then((snapshot) => {
      if (!active) return;
      setUser(snapshot.user);
    });

    const unsubscribe = subscribeToSupabaseAuth((snapshot) => {
      if (!active) return;
      setUser(snapshot.user);
      window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [supabaseConfigured]);

  if (!supabaseConfigured) {
    return (
      <Badge variant="inferred">
        <ShieldCheck className="size-3" />
        <span>Local Draft Mode</span>
      </Badge>
    );
  }

  const handleSignOut = async () => {
    await signOutFromSupabase();
    setUser(null);
    window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {user ? (
        <>
          <Badge variant="verified">
            <ShieldCheck className="size-3" />
            <span className="max-w-[180px] truncate">
              Cloud Sync · {user.email ?? "Signed in"}
            </span>
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void handleSignOut()}
          >
            <LogOut className="size-3" />
            <span>Sign Out</span>
          </Button>
        </>
      ) : (
        <>
          <Badge variant="inferred">
            <ShieldCheck className="size-3" />
            <span>Local Draft Mode</span>
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="xs"
            nativeButton={false}
            render={
              <Link
                href="/login"
                onClick={() => saveOAuthNextPath(pathname || "/dashboard")}
              />
            }
          >
            <LogIn className="size-3" />
            <span>Sign In</span>
          </Button>
        </>
      )}
    </div>
  );
}
