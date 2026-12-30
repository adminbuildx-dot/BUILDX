import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { isOpen, isStageKey, readLaunchStage } from "../launch-stage";
import { OPEN_ACCESS, decideAccess } from "../site-access/types";

const key = "0123456789abcdef0123456789abcdef";
const keyHash = createHash("sha256").update(key).digest("hex");

test("only the current stage link unlocks the button", () => {
  const stage = readLaunchStage({ mode: "live", keyHash });
  assert.equal(isStageKey(stage, key), true);
  for (const wrong of ["", null, undefined, 1, keyHash, key.replace("0", "1"), key.toUpperCase()]) {
    assert.equal(isStageKey(stage, wrong), false, String(wrong));
  }
  assert.equal(isStageKey({ ...stage, mode: "off" }, key), false);
  assert.equal(isStageKey({ ...stage, keyHash: "" }, key), false);
});

test("nothing saved means the launch screen is off", () => {
  for (const raw of [null, undefined, "live", { mode: "LIVE" }]) {
    assert.equal(readLaunchStage(raw).mode, "off");
  }
});

test("open follows Launch Controls", () => {
  assert.equal(isOpen(null), false);
  assert.equal(isOpen({ portalOpen: true }), true);
  assert.equal(isOpen({ autoOpen: true, opensAt: "" }), false);
  assert.equal(isOpen({ autoOpen: true, opensAt: "2020-01-01T00:00:00Z" }), true);
  assert.equal(isOpen({ autoOpen: false, opensAt: "2020-01-01T00:00:00Z" }), false);
});

test("the launch endpoint works while the portal is closed", () => {
  const closed = { ...OPEN_ACCESS, portalOpen: false };
  assert.deepEqual(decideAccess("/api/launch", closed), { kind: "allow" });
});
