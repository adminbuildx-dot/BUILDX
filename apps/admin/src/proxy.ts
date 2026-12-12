import { buildCsp, createNonce } from "@buildx/auth/csp";
import { updateSession } from "@buildx/auth/proxy";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "./env";

export async function proxy(request: NextRequest) {
  // Webhooks (signatures) and cron (bearer secret) authenticate themselves, not with cookies.
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/webhooks/") || pathname.startsWith("/api/cron/"))
    return NextResponse.next();

  // Legacy root-app routes are compatibility screens backed by the former local-store
  // implementation. Redirect UI routes to the real src/app console.
  const legacyRedirects: Record<string, string> = {
    "/dashboard": "/",
    "/projects": "/approvals",
    "/email": "/email/settings",
    "/logs": "/audit",
  };
  if (legacyRedirects[pathname]) {
    const url = request.nextUrl.clone();
    url.pathname = legacyRedirects[pathname];
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/projects/")) {
    const id = pathname.slice("/projects/".length);
    const url = request.nextUrl.clone();
    url.pathname = `/approvals/${id}`;
    return NextResponse.redirect(url);
  }
  if (
    pathname.startsWith("/events/") &&
    !["/events/new", "/events/tasks", "/events/registrations", "/events/certificates"].includes(
      pathname,
    )
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/events";
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/principals") || pathname.startsWith("/verify/")) {
    return new NextResponse("Legacy mock route disabled. Use the Supabase-backed console.", {
      status: 410,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // Legacy root-app API routes used fake/local-store responses. Disable them rather than
  // exposing demo operations; real src/app APIs and webhooks remain available.
  if (pathname.startsWith("/api/")) {
    return new NextResponse("Legacy mock API disabled. Use the Supabase-backed console.", {
      status: 410,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const nonce = createNonce();
  const csp = buildCsp({
    nonce,
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
  });
  return updateSession(request, {
    publicPaths: ["/login", "/forbidden"],
    loginPath: "/login",
    requireAdmin: true,
    studentUrl: process.env.NEXT_PUBLIC_APP_URL,
    afterLoginPath: "/",
    requestHeaders: { "x-nonce": nonce, "Content-Security-Policy": csp },
    responseHeaders: { "Content-Security-Policy": csp },
  });
}

export const config = {
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
