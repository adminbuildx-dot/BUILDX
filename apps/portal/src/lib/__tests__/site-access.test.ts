import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applicantMessage, escapeHtml } from "../join-email";
import { cleanSource } from "../join";
import {
  checkValues,
  cleanValues,
  defaultFields,
  readFields,
  toAnswers,
  type JoinField,
} from "../join-fields";
import { OPEN_ACCESS, decideAccess } from "../site-access/types";

const closed = { ...OPEN_ACCESS, portalOpen: false, signupsOpen: false };

test("a closed portal sends pages to the form and refuses endpoints", () => {
  const full = { ...closed, applicationsOpen: false };
  for (const path of ["/", "/login", "/signup", "/auth/google", "/projects/new"]) {
    const from = path === "/signup" ? "signup" : "login";
    assert.deepEqual(decideAccess(path, closed), { kind: "redirect", to: `/join?from=${from}` });
    assert.deepEqual(decideAccess(path, full), { kind: "redirect", to: "/closed" });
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

test("turning off email sign-up leaves Google sign-up and password login working", () => {
  const googleOnly = { ...OPEN_ACCESS, emailSignupsOpen: false };
  assert.equal(decideAccess("/api/auth/signup", googleOnly).kind, "refuse");
  for (const path of ["/signup", "/login", "/api/auth/login", "/auth/google"]) {
    assert.equal(decideAccess(path, googleOnly).kind, "allow", path);
  }
  assert.equal(decideAccess("/api/auth/signup", OPEN_ACCESS).kind, "allow");
});

const standard = defaultFields([
  { code: "AI&ML", name: "Artificial Intelligence" },
  { code: "CSE", name: "Computer Science" },
]);
const good = {
  fullName: " Test Person ",
  email: "Test.One@SVCE.edu.in",
  phone: "90000 00001",
  rollNumber: "24bf1a0001",
  department: "CSE · Computer Science",
  motivation: "I enjoy building things.",
};

test("applications are cleaned and checked", () => {
  const values = cleanValues(standard, { ...good, extra: "ignored" });
  assert.deepEqual(checkValues(standard, values), {});
  assert.equal(values.rollNumber, "24BF1A0001");
  assert.equal("extra" in values, false);
  assert.equal(cleanSource("CSE Seminar!"), "cse-seminar");
  assert.deepEqual(Object.keys(checkValues(standard, cleanValues(standard, {}))).sort(), [
    "email",
    "fullName",
    "motivation",
    "phone",
    "rollNumber",
  ]);
});

test("the department list leaves out AI&ML", () => {
  assert.deepEqual(standard.find((item) => item.id === "department")?.options, [
    "CSE · Computer Science",
    "Other",
  ]);
});

test("only the college email domain is accepted", () => {
  const error = (email: string) =>
    checkValues(standard, cleanValues(standard, { ...good, email })).email;
  for (const email of ["a@gmail.com", "a@svce.edu.in.evil.com", "a@x.svce.edu.in"]) {
    assert.ok(error(email), email);
  }
  assert.equal(error("a.b1@svce.edu.in"), undefined);
});

test("staff can add questions, and the ones that identify a student always stay", () => {
  const custom = (extra: Partial<JoinField>) => ({
    id: "q1",
    type: "select",
    label: "Team",
    options: ["A", "B"],
    required: true,
    ...extra,
  });
  const result = readFields([custom({})]);
  assert.ok(result.ok);
  assert.deepEqual(
    result.fields.map((item) => item.id),
    ["fullName", "phone", "email", "rollNumber", "q1"],
  );
  const check = (q1: unknown) =>
    checkValues(result.fields, cleanValues(result.fields, { ...good, q1 })).q1;
  assert.ok(check("C") && check(""));
  assert.equal(check("B"), undefined);
  assert.deepEqual(toAnswers(result.fields, { ...good, q1: "B" }), [
    { id: "q1", label: "Team", value: "B" },
  ]);
  const locked = readFields([{ id: "email", type: "text", label: "Mail", required: false }]);
  const email = locked.ok ? locked.fields.find((item) => item.id === "email") : undefined;
  assert.deepEqual([email?.type, email?.required, email?.label], ["email", true, "Mail"]);
  assert.equal(readFields([custom({ options: ["A"] })]).ok, false);
  assert.equal(readFields([custom({ label: " " })]).ok, false);
  assert.equal(readFields([custom({}), custom({})]).ok, false);
});

test("links and choices are checked", () => {
  const form = readFields([
    { id: "l", type: "url", label: "Link" },
    { id: "c", type: "checkboxes", label: "Days", options: ["Mon", "Tue"] },
  ]);
  assert.ok(form.ok);
  const values = cleanValues(form.fields, { ...good, l: "javascript:alert(1)", c: ["Tue", "X"] });
  assert.deepEqual(values.c, ["Tue"]);
  assert.deepEqual(Object.keys(checkValues(form.fields, values)), ["l"]);
});

test("the admin console uses the same form rules", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.equal(read("../join-fields.ts"), read("../../../../admin/lib/join-fields.ts"));
});

test("emails escape applicant text", () => {
  assert.equal(escapeHtml(`<a href="x">`), "&lt;a href=&quot;x&quot;&gt;");
  const values = cleanValues(standard, { ...good, fullName: "Win at http://x.co" });
  assert.ok(checkValues(standard, values).fullName);
  const message = applicantMessage(
    {
      fullName: "A <b>",
      email: "a@svce.edu.in",
      phone: "9000000001",
      rollNumber: "24BF1A0001",
      department: "CSE",
      year: "3",
      roleTitle: "Web",
      roleCode: "BX-WEB",
      reference: "BXA-1",
    },
    "https://app.buildxsvce.me/join/confirm/x",
    "https://app.buildxsvce.me/brand/buildx-wordmark.png",
  );
  assert.ok(message.html.includes("A &lt;b&gt;") && !message.html.includes("A <b>"));
});
