import assert from "node:assert/strict";
import test from "node:test";
import { buildGoogleSignInUrl, readGoogleReply } from "../google-sign-in";

test("Google is asked to return to our own domain", () => {
  const url = new URL(
    buildGoogleSignInUrl({
      clientId: "id",
      origin: "https://app.buildxsvce.me",
      hashedNonce: "h",
      state: "s",
      hostedDomain: "svce.edu.in",
    }),
  );
  assert.equal(url.searchParams.get("redirect_uri"), "https://app.buildxsvce.me/auth/google");
  assert.equal(url.searchParams.get("nonce"), "h");
});

test("a reply is accepted only for the sign-in this browser started", () => {
  assert.deepEqual(readGoogleReply("#id_token=t&state=s", "s"), { token: "t" });
  assert.deepEqual(readGoogleReply("#id_token=t&state=other", "s"), { error: "failed" });
  assert.deepEqual(readGoogleReply("#id_token=t", undefined), { error: "failed" });
  assert.deepEqual(readGoogleReply("#error=access_denied&state=s", "s"), { error: "cancelled" });
});
