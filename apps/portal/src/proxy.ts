import { type NextRequest, NextResponse } from "next/server";
import { DEVICE_COOKIE, isDeviceId } from "@/lib/join-identity";
import { getSiteAccess } from "@/lib/site-access/server";
import { PREVIEW_COOKIE, decideAccess, isAlwaysAvailable } from "@/lib/site-access/types";

/** Applies the switches staff set in the admin console before any page or endpoint runs. */
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (isAlwaysAvailable(pathname)) {
    const response = NextResponse.next();
    if (pathname.startsWith("/join") && !isDeviceId(request.cookies.get(DEVICE_COOKIE)?.value)) {
      response.cookies.set(DEVICE_COOKIE, crypto.randomUUID(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return response;
  }

  const offeredKey = searchParams.get("preview") ?? undefined;
  const access = await getSiteAccess(offeredKey ?? request.cookies.get(PREVIEW_COOKIE)?.value);

  if (offeredKey) {
    // Move the key out of the address bar and into a cookie page scripts cannot read.
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("preview");
    const response = NextResponse.redirect(clean);
    if (access.preview) {
      response.cookies.set(PREVIEW_COOKIE, offeredKey, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return response;
  }

  const decision = decideAccess(pathname, access);
  if (decision.kind === "redirect") {
    const response = NextResponse.redirect(new URL(decision.to, request.url));
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  if (decision.kind === "refuse") {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        closed: decision.closed,
        error: decision.message,
        message: decision.message,
      },
      { status: decision.closed ? 503 : 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)"],
};
