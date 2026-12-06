"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getSupabaseAuthSession,
  signInWithSupabasePassword,
  signOutFromSupabase,
  signUpWithSupabasePassword,
  subscribeToSupabaseAuth,
  type AuthUserSummary,
} from "@/services/auth/supabase-auth.service";

interface SupabaseAuthControlProps {
  supabaseConfigured: boolean;
}

export function SupabaseAuthControl({
  supabaseConfigured,
}: SupabaseAuthControlProps) {
  const [user, setUser] = React.useState<AuthUserSummary | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [authMode, setAuthMode] = React.useState<"signin" | "signup">("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      if (authMode === "signin") {
        const res = await signInWithSupabasePassword(email, password);
        if (res.error) {
          setFeedback({ type: "error", message: res.error });
          return;
        }
        setUser(res.user);
        setModalOpen(false);
        setPassword("");
        window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
      } else {
        const res = await signUpWithSupabasePassword(email, password);
        if (res.error) {
          setFeedback({ type: "error", message: res.error });
          return;
        }
        if (res.needsEmailConfirmation) {
          setFeedback({
            type: "success",
            message:
              "Account created. Check your inbox to confirm your email, then sign in.",
          });
          setAuthMode("signin");
          setPassword("");
          return;
        }
        setUser(res.user);
        setModalOpen(false);
        setPassword("");
        window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFromSupabase();
    setUser(null);
    window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
  };

  return (
    <>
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
              onClick={() => {
                setFeedback(null);
                setModalOpen(true);
              }}
            >
              <LogIn className="size-3" />
              <span>Sign In</span>
            </Button>
          </>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Supabase Account Sign In"
        >
          <div className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {authMode === "signin"
                    ? "Sign in to ReachForge Cloud Sync"
                    : "Create ReachForge Account"}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Owner-scoped Supabase Auth keeps your profile, drafts, and
                  activity private (`auth.uid() = user_id`).
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close sign in dialog"
                onClick={() => setModalOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="mt-4 flex gap-1.5 rounded-md border border-border bg-surface-subtle p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setFeedback(null);
                }}
                className={`flex-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  authMode === "signin"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setFeedback(null);
                }}
                className={`flex-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  authMode === "signup"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Create Account
              </button>
            </div>

            {feedback && (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`mt-3 flex items-start gap-2 rounded-md border p-2.5 text-xs ${
                  feedback.type === "error"
                    ? "border-destructive/30 bg-destructive/5 text-destructive"
                    : "border-status-verified-border bg-status-verified-bg text-status-verified-fg"
                }`}
              >
                {feedback.type === "error" ? (
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div className="space-y-1">
                <Label htmlFor="auth-email" className="text-xs">
                  Email address
                </Label>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.edu.in"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="auth-password" className="text-xs">
                  Password
                </Label>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting && <Loader2 className="size-3.5 animate-spin" />}
                  <span>
                    {authMode === "signin" ? "Sign In" : "Create Account"}
                  </span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
