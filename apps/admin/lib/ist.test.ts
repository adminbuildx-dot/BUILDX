import assert from "node:assert/strict";
import test from "node:test";
import { istDate, istTime, istToUtcIso } from "./ist";

test("event times typed in IST round-trip through UTC storage", () => {
  const stored = istToUtcIso("2027-01-10", "09:00");
  assert.equal(stored, "2027-01-10T03:30:00.000Z");
  assert.equal(istDate(stored), "2027-01-10");
  assert.equal(istTime(stored), "09:00");
});

test("early-morning IST keeps its own calendar day", () => {
  const stored = istToUtcIso("2027-01-10", "00:00");
  assert.equal(stored, "2027-01-09T18:30:00.000Z");
  assert.equal(istDate(stored), "2027-01-10");
});

test("invalid input is rejected instead of stored", () => {
  assert.throws(() => istToUtcIso("not-a-date", "09:00"));
});
