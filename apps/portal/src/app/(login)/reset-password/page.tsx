"use client";

import { KeyRound, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

/** Opens the session carried by an emailed link (invitation or password reset). */
async function openLinkSession(): Promise<string | null> {
  const supabase = createBrowserSupabaseClient();
  if (!supabase) return "Sign-in is unavailable right now. Please try again later.";
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  const expired = "This link has expired or was already used. Request a new one.";
  // Drop the tokens from the address bar and history before doing anything else.
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    return error ? expired : null;
  }
  if (hash.get("error")) return expired;
  const { data } = await supabase.auth.getSession();
  return data.session ? null : expired;
}

export default function ResetPasswordPage() {
  const started = useRef(false);
  const [phase, setPhase] = useState<"checking" | "ready" | "invalid">("checking");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void openLinkSession().then((problem) => {
      setLinkError(problem ?? "");
      setPhase(problem ? "invalid" : "ready");
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setSaving(true);
    setError(undefined);
    const supabase = createBrowserSupabaseClient();
    const { error: updateError } = (await supabase?.auth.updateUser({ password })) ?? {
      error: new Error("Sign-in is unavailable right now."),
    };
    if (updateError) {
      setSaving(false);
      return setError(updateError.message);
    }
    window.location.assign("/");
  };

  return (
    <AuthCardShell
      title="Choose a new password"
      subtitle={
        phase === "invalid"
          ? "We could not open this link."
          : "You will be signed in once it is saved."
      }
    >
      {phase === "checking" ? (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Checking your link…
        </p>
      ) : phase === "invalid" ? (
        <div className="grid gap-4">
          <p role="alert" className="text-sm">
            {linkError}
          </p>
          <Button asChild>
            <Link href="/forgot-password">Send a new link</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <FormField label="New password" htmlFor="reset-new" required error={error}>
            <Input
              id="reset-new"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Confirm new password" htmlFor="reset-confirm" required>
            <Input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </FormField>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <KeyRound className="size-4" aria-hidden />
            )}
            {saving ? "Saving…" : "Save password"}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}
