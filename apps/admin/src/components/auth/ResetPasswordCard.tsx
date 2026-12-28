"use client";

import { KeyRound } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/input-primitives";
import { PasswordInput } from "@/components/ui/password-input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/** Opens the session carried by an emailed link (invitation or password reset). */
async function openLinkSession(): Promise<string | null> {
  const supabase = getSupabaseBrowserClient();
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

/** Landing page for staff invitations and password-reset emails. */
export function ResetPasswordCard() {
  const started = useRef(false);
  const [phase, setPhase] = useState<"checking" | "ready" | "invalid">("checking");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void openLinkSession().then((problem) => {
      setLinkError(problem ?? "");
      setPhase(problem ? "invalid" : "ready");
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords do not match.");
    setSaving(true);
    setError("");
    try {
      // Goes through the server so the platform's password rules apply.
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: password, confirmPassword: confirm }),
      });
      const data = (await res.json()) as { error?: string; errors?: Record<string, string> };
      if (!res.ok) {
        setError(
          Object.values(data.errors ?? {})[0] ?? data.error ?? "Your password could not be saved.",
        );
        return;
      }
      window.location.assign("/");
    } catch {
      setError("Network error while saving your password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f4f7fc] p-4 text-slate-900">
      <Card className="w-full max-w-md rounded-2xl border-slate-200/80 shadow-sm">
        <CardContent className="space-y-5 px-6 py-8">
          <div className="space-y-2 text-center">
            <Image
              src="/assets/brand_buildx_x_mark.png"
              alt="BuildX"
              width={44}
              height={44}
              className="mx-auto h-11 w-11 object-contain"
            />
            <h1 className="font-display text-xl font-bold tracking-tight">Choose a password</h1>
          </div>
          {phase === "checking" ? (
            <p role="status" className="text-center text-sm text-slate-600">
              Checking your link…
            </p>
          ) : phase === "invalid" ? (
            <div className="space-y-4 text-center">
              <p role="alert" className="text-sm text-slate-700">
                {linkError}
              </p>
              <a href="/login" className="text-sm font-medium text-[#1a73e8] underline">
                Go to sign in and use “Forgot password?”
              </a>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <PasswordInput
                  id="new-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </div>
              {error ? (
                <p role="alert" className="text-xs text-rose-600">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                disabled={saving}
                className="w-full bg-[#1a73e8] text-white hover:bg-[#1557b0]"
              >
                <KeyRound className="mr-1.5 h-4 w-4" />
                {saving ? "Saving…" : "Save password"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
