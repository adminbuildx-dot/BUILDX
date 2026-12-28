import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { DOMAIN_ERROR_MESSAGE, isAllowedCollegeEmail, normalizeEmail } from "@/lib/auth-config";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message: "Password reset is unavailable right now. Please try again later.",
      },
      { status: 503 },
    );
  }

  let body: { email?: string };
  try {
    body = (await request.json()) as { email?: string };
  } catch {
    return NextResponse.json(
      { status: "error", message: "Invalid request payload." },
      { status: 400 },
    );
  }

  const email = normalizeEmail(body.email ?? "");
  if (!email || !isAllowedCollegeEmail(email)) {
    return NextResponse.json({ status: "error", message: DOMAIN_ERROR_MESSAGE }, { status: 400 });
  }

  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message: "Password reset is unavailable right now. Please try again later.",
      },
      { status: 503 },
    );
  }

  const origin = new URL(request.url).origin;
  // Implicit flow, so the emailed link also works on a different device or browser.
  const supabase = createClient(url, anonKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/reset-password`,
  });
  if (error?.status === 429) {
    return NextResponse.json(
      { status: "error", message: "Too many requests. Please wait a few minutes and try again." },
      { status: 429 },
    );
  }

  // Always return a non-enumerating success response
  return NextResponse.json({
    status: "success",
    message:
      "If an eligible @svce.edu.in account exists for that email, recovery instructions have been sent.",
  });
}
