/**
 * Google sign-in that returns to our own domain, so Google shows buildxsvce.me instead of the
 * Supabase project address. Google hands back a signed ID token, which Supabase then verifies.
 * Off until NEXT_PUBLIC_GOOGLE_CLIENT_ID is set and `<portal>/auth/google` is registered in Google.
 */
const STORAGE_KEY = "buildx-google-sign-in";

export const GOOGLE_RETURN_PATH = "/auth/google";

export function googleClientId(): string | undefined {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || undefined;
}

export function buildGoogleSignInUrl(input: {
  clientId: string;
  origin: string;
  hashedNonce: string;
  state: string;
  hostedDomain: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: `${input.origin}${GOOGLE_RETURN_PATH}`,
    response_type: "id_token",
    scope: "openid email profile",
    nonce: input.hashedNonce,
    state: input.state,
    hd: input.hostedDomain,
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Reads Google's reply. The state must match the one this browser started with. */
export function readGoogleReply(
  hash: string,
  expectedState: string | undefined,
): { token: string } | { error: "cancelled" | "failed" } {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.get("error") === "access_denied") return { error: "cancelled" };
  const token = params.get("id_token");
  if (!token || !expectedState || params.get("state") !== expectedState) return { error: "failed" };
  return { token };
}

/** Prepares a one-time sign-in and returns the Google address to open. */
export async function startGoogleSignIn(clientId: string, hostedDomain: string): Promise<string> {
  const nonce = crypto.randomUUID() + crypto.randomUUID();
  const state = crypto.randomUUID();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  const hashedNonce = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ nonce, state }));
  return buildGoogleSignInUrl({
    clientId,
    origin: window.location.origin,
    hashedNonce,
    state,
    hostedDomain,
  });
}

/** Returns the pending sign-in once; a second read finds nothing. */
export function takePendingGoogleSignIn(): { nonce: string; state: string } | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
  try {
    return raw ? (JSON.parse(raw) as { nonce: string; state: string }) : null;
  } catch {
    return null;
  }
}
