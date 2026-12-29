import assert from "node:assert/strict";
import test from "node:test";
import { cleanJoinInput, validateJoinInput } from "../join";
import { OPEN_ACCESS, decideAccess } from "../site-access/types";

const closed = { ...OPEN_ACCESS, portalOpen: false, signupsOpen: false };

test("a closed portal sends pages to the holding page and refuses endpoints", () => {
  for (const path of ["/", "/login", "/signup", "/auth/google", "/projects/new"]) {
    assert.deepEqual(decideAccess(path, closed), { kind: "redirect", to: "/closed" });
  }
  for (const path of ["/api/auth/login", "/api/portal/me", "/api/portal/action", "/api"]) {
    const decision = decideAccess(path, closed);
    assert.equal(decision.kind === "refuse" && decision.closed, true, path);
  }
});

test("applications, public images and sign-out keep working while closed", () => {
  for (const path of ["/join", "/join/BX-CORE", "/api/join", "/api/storage/r2/a.png"]) {
    assert.deepEqual(decideAccess(path, closed), { kind: "allow" });
  }
  assert.equal(decideAccess("/joined", closed).kind, "redirect");
  assert.equal(decideAccess("/closed", closed).kind, "allow");
});

test("the staff preview link opens the portal but not sign-ups", () => {
  const preview = { ...closed, preview: true };
  assert.equal(decideAccess("/login", preview).kind, "allow");
  assert.equal(decideAccess("/api/auth/signup", preview).kind, "refuse");
});

test("pausing sign-ups leaves sign-in open", () => {
  const paused = { ...OPEN_ACCESS, signupsOpen: false };
  assert.equal(decideAccess("/login", paused).kind, "allow");
  assert.equal(decideAccess("/signup", paused).kind, "redirect");
  assert.deepEqual(decideAccess("/closed", OPEN_ACCESS), { kind: "redirect", to: "/" });
});

test("applications are cleaned and checked", () => {
  const good = cleanJoinInput({
    roleCode: "bx-core",
    fullName: " Test Person ",
    email: "Test@Example.com",
    phone: "90000 00001",
    motivation: "I enjoy building things with other people.",
    consent: true,
    source: "CSE Seminar!",
  });
  assert.deepEqual(validateJoinInput(good), {});
  assert.equal(good.roleCode, "BX-CORE");
  assert.equal(good.source, "cse-seminar");
  const bad = validateJoinInput(cleanJoinInput({ workUrl: "javascript:alert(1)", consent: "yes" }));
  assert.deepEqual(Object.keys(bad).sort(), [
    "consent",
    "email",
    "fullName",
    "motivation",
    "phone",
    "roleCode",
    "workUrl",
  ]);
});
