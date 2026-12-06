"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  consumeOAuthErrorFromUrl,
  consumeOAuthNextPath,
  getSupabaseAuthSession,
  subscribeToSupabaseAuth,
} from "@/services/auth/supabase-auth.service";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = React.useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = React.useState("Completing Google sign-in…");

  React.useEffect(() => {
    let active = true;

    const completeSignIn = async () => {
      const urlError = consumeOAuthErrorFromUrl();
      if (urlError) {
        if (!active) return;
        setStatus("error");
        setMessage(urlError);
        return;
      }

      const snapshot = await getSupabaseAuthSession();
      if (!active) return;

      if (snapshot.user) {
        setStatus("success");
        setMessage(
          `Signed in as ${snapshot.user.email ?? "your Google account"}. Redirecting…`
        );
        window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
        const nextPath = consumeOAuthNextPath("/dashboard");
        router.replace(nextPath);
        return;
      }

      if (snapshot.error) {
        setStatus("error");
        setMessage(snapshot.error);
        return;
      }

      setStatus("error");
      setMessage(
        "No authenticated session was returned. Check Supabase Redirect URLs include this callback route and try signing in again."
      );
    };

    const unsubscribe = subscribeToSupabaseAuth((snapshot) => {
      if (!active || !snapshot.user) return;
      setStatus("success");
      setMessage(
        `Signed in as ${snapshot.user.email ?? "your Google account"}. Redirecting…`
      );
      window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
      const nextPath = consumeOAuthNextPath("/dashboard");
      router.replace(nextPath);
    });

    void completeSignIn();

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-sm">
        <div className="flex items-start gap-3">
          {status === "loading" && (
            <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-foreground" />
          )}
          {status === "success" && (
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-status-verified-fg" />
          )}
          {status === "error" && (
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
          )}
          <div className="space-y-2">
            <h1 className="text-base font-semibold text-foreground">
              {status === "loading"
                ? "Signing in to ReachForge"
                : status === "success"
                ? "Google Sign-In Complete"
                : "Sign-In Could Not Complete"}
            </h1>
            <p className="text-sm text-muted-foreground">{message}</p>
            {status === "error" && (
              <div className="pt-2">
                <Button
                  type="button"
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/dashboard" />}
                >
                  Back to Dashboard
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
