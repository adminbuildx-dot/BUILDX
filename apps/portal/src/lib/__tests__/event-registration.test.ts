import assert from "node:assert/strict";
import test from "node:test";
import { eventRegistrationBlock, eventTicketCode } from "../event-registration";

const NOW = Date.parse("2027-01-10T06:00:00Z");
const open = {
  status: "published",
  ends_at: "2027-01-12T11:30:00Z",
  registration_starts_at: "2027-01-01T00:00:00Z",
  registration_ends_at: "2027-01-11T00:00:00Z",
};

test("open events accept registrations", () => {
  assert.equal(eventRegistrationBlock(open, NOW), null);
  assert.equal(eventRegistrationBlock({ status: "published" }, NOW), null);
});

test("draft, not-yet-open, closed and finished events are refused", () => {
  assert.match(eventRegistrationBlock({ ...open, status: "draft" }, NOW) ?? "", /not open/);
  assert.match(
    eventRegistrationBlock({ ...open, registration_starts_at: "2027-01-11T00:00:00Z" }, NOW) ?? "",
    /not opened/,
  );
  assert.match(
    eventRegistrationBlock({ ...open, registration_ends_at: "2027-01-09T00:00:00Z" }, NOW) ?? "",
    /closed/,
  );
  assert.match(
    eventRegistrationBlock(
      { ...open, registration_ends_at: null, ends_at: "2027-01-09T00:00:00Z" },
      NOW,
    ) ?? "",
    /ended/,
  );
});

test("ticket codes are stable per registration", () => {
  assert.equal(eventTicketCode("abcdef12-3456-4000-8000-000000000000"), "BX-EVT-ABCDEF12");
});
