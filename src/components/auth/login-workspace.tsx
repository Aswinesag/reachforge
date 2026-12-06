"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  clearReachForgeLocalStorage,
  consumeOAuthErrorFromUrl,
  consumeOAuthNextPath,
  getSupabaseAuthSession,
  signInWithGoogleOAuth,
  signInWithSupabasePassword,
  signOutFromSupabase,
  signUpWithSupabasePassword,
  type AuthUserSummary,
} from "@/services/auth/supabase-auth.service";

interface LoginWorkspaceProps {
  supabaseConfigured: boolean;
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.7-.06-1.37-.18-2.02H12v3.83h5.38a4.6 4.6 0 0 1-1.99 3.02v2.5h3.22c1.89-1.74 2.99-4.3 2.99-7.33Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.61-2.44l-3.22-2.5c-.9.6-2.04.96-3.39.96-2.6 0-4.8-1.76-5.59-4.12H3.08v2.58A9.99 9.99 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.9a5.99 5.99 0 0 1 0-3.8V7.52H3.08a9.99 9.99 0 0 0 0 8.96l3.33-2.58Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.98c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2A9.99 9.99 0 0 0 3.08 7.52l3.33 2.58c.79-2.36 2.99-4.12 5.59-4.12Z"
      />
    </svg>
  );
}

export function LoginWorkspace({ supabaseConfigured }: LoginWorkspaceProps) {
  const router = useRouter();
  const [user, setUser] = React.useState<AuthUserSummary | null>(null);
  const [authMode, setAuthMode] = React.useState<"signin" | "signup">("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [oauthSubmitting, setOauthSubmitting] = React.useState(false);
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

      const urlError = consumeOAuthErrorFromUrl();
      if (urlError) {
        setFeedback({ type: "error", message: urlError });
        return;
      }

      if (snapshot.error && !snapshot.user) {
        setFeedback({ type: "error", message: snapshot.error });
      }
    });

    return () => {
      active = false;
    };
  }, [supabaseConfigured]);

  const handleGoogleSignIn = async () => {
    setOauthSubmitting(true);
    setFeedback(null);

    try {
      const res = await signInWithGoogleOAuth();
      if (res.error) {
        setFeedback({ type: "error", message: res.error });
        setOauthSubmitting(false);
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Unable to start Google sign-in. Please try again.",
      });
      setOauthSubmitting(false);
    }
  };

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
        setPassword("");
        window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
        router.replace(consumeOAuthNextPath("/dashboard"));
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
        setPassword("");
        window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
        router.replace(consumeOAuthNextPath("/dashboard"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFromSupabase();
    setUser(null);
    window.dispatchEvent(new CustomEvent("reachforge:auth-changed"));
    setFeedback({
      type: "success",
      message: "Signed out of Cloud Sync.",
    });
  };

  const handleResetLocalData = () => {
    const removedCount = clearReachForgeLocalStorage();
    setFeedback({
      type: "success",
      message:
        removedCount > 0
          ? `Cleared ${removedCount} localStorage item(s) (profile, drafts, matches, activity). You can now sign up fresh.`
          : "No localStorage profile or draft data was present.",
    });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <Badge variant="verified">
            <ShieldCheck className="size-3" />
            <span>ReachForge Auth</span>
          </Badge>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {user
                ? "Signed in to ReachForge"
                : authMode === "signin"
                ? "Sign in to ReachForge"
                : "Create your ReachForge account"}
            </h1>
            <p className="text-xs text-muted-foreground">
              Owner-scoped Supabase Auth keeps your profile, drafts, and
              outreach activity private (`auth.uid() = user_id`).
            </p>
          </div>

          {!supabaseConfigured ? (
            <div className="mt-4 rounded-md border border-border bg-surface-subtle p-3.5 text-xs text-muted-foreground">
              Supabase environment variables are not configured. ReachForge is
              currently running in Local Draft Mode.
            </div>
          ) : user ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-md border border-status-verified-border bg-status-verified-bg p-3 text-xs text-status-verified-fg">
                Currently signed in as{" "}
                <span className="font-semibold">
                  {user.email ?? "authenticated user"}
                </span>
                .
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/dashboard" />}
                >
                  Go to Dashboard
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSignOut()}
                >
                  Sign Out
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 flex gap-1.5 rounded-md border border-border bg-surface-subtle p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                    setFeedback(null);
                  }}
                  className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
                  className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

              <div className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  className="h-10 w-full justify-center gap-2 font-medium"
                  disabled={submitting || oauthSubmitting}
                  onClick={() => void handleGoogleSignIn()}
                >
                  {oauthSubmitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <GoogleIcon />
                  )}
                  <span>Continue with Google</span>
                </Button>
              </div>

              <div className="my-4 flex items-center gap-2.5">
                <div className="h-px flex-1 bg-border" />
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  or with email
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="login-email" className="text-xs">
                    Email address
                  </Label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    disabled={submitting || oauthSubmitting}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.edu.in"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="login-password" className="text-xs">
                    Password
                  </Label>
                  <Input
                    id="login-password"
                    type="password"
                    required
                    minLength={6}
                    disabled={submitting || oauthSubmitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                </div>

                <Button
                  type="submit"
                  size="default"
                  className="h-10 w-full"
                  disabled={submitting || oauthSubmitting}
                >
                  {submitting && <Loader2 className="size-4 animate-spin" />}
                  <span>
                    {authMode === "signin" ? "Sign In" : "Create Account"}
                  </span>
                </Button>
              </form>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-foreground">
              Starting fresh?
            </p>
            <p className="text-[11px] text-muted-foreground">
              Remove saved profile &amp; draft data from browser localStorage.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleResetLocalData}
            className="shrink-0 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3" />
            <span>Clear Local Data</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
