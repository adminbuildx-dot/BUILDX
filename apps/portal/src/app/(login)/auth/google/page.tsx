"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { isAllowedCollegeEmail } from "@/lib/auth-config";
import { readGoogleReply, takePendingGoogleSignIn } from "@/lib/google-sign-in";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

async function finishSignIn(): Promise<string> {
  const pending = takePendingGoogleSignIn();
  const reply = readGoogleReply(window.location.hash, pending?.state);
  // Remove the token from the address bar and history before using it.
  window.history.replaceState(null, "", window.location.pathname);
  if ("error" in reply)
    return reply.error === "cancelled" ? "/login" : "/login?error=google_failed";

  const supabase = createBrowserSupabaseClient();
  if (!supabase) return "/login?error=supabase_not_configured";
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: reply.token,
    nonce: pending?.nonce,
  });
  if (error || !data.user) {
    const access = (await fetch("/api/site-access")
      .then((res) => res.json())
      .catch(() => null)) as { signupsOpen?: boolean } | null;
    if (access?.signupsOpen === false && /database error|closed/i.test(error?.message ?? "")) {
      return "/login?error=signups_closed";
    }
    return /database error|svce|domain/i.test(error?.message ?? "")
      ? "/login?error=unauthorized_domain"
      : "/login?error=google_failed";
  }
  if (!isAllowedCollegeEmail(data.user.email ?? "")) {
    await supabase.auth.signOut();
    return "/login?error=unauthorized_domain";
  }
  return "/";
}

export default function GoogleReturnPage() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void finishSignIn()
      .catch(() => "/login?error=google_failed")
      .then((path) => window.location.replace(path));
  }, []);

  return (
    <AuthCardShell title="Signing you in" subtitle="This takes a moment.">
      <p role="status" className="text-muted-foreground flex justify-center">
        <Loader2 className="size-5 animate-spin" aria-label="Signing in" />
      </p>
    </AuthCardShell>
  );
}
