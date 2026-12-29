import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applicationsCsv, joinLink, suggestRoleCode, ROLE_CODE_PATTERN } from "./applications";
import { DEFAULT_BRANDING, brandImageUrl, validateBranding } from "./branding";
import {
  DEFAULT_ASSISTANT,
  DEFAULT_CONTENT,
  isSafeLink,
  readAssistant,
  readContent,
} from "./site-content";
import { DEFAULT_SITE_ACCESS, isPortalOpen, validateSiteAccess } from "./site-access";
import { getNavigationForRole } from "./config/navigation";

test("the portal opens by itself only when asked and only once the time has passed", () => {
  const closed = { ...DEFAULT_SITE_ACCESS, portalOpen: false, opensAt: "2027-01-01T04:00:00.000Z" };
  const after = new Date("2027-01-01T04:00:01Z");
  assert.equal(isPortalOpen(closed, after), false);
  assert.equal(isPortalOpen({ ...closed, autoOpen: true }, after), true);
  assert.equal(
    isPortalOpen({ ...closed, autoOpen: true }, new Date("2027-01-01T03:59:59Z")),
    false,
  );
});

test("holding page input is checked and the preview key cannot be chosen by the browser", () => {
  const { settings, errors } = validateSiteAccess(
    { previewKey: "mine", autoOpen: true, buttonUrl: "javascript:alert(1)", buttonLabel: "Go" },
    "server-key",
  );
  assert.equal(settings.previewKey, "server-key");
  assert.ok(errors.opensAt);
  assert.ok(errors.buttonUrl);
});

test("email sign-up only turns off when staff ask for it", () => {
  assert.equal(validateSiteAccess({}, "k").settings.emailSignupsOpen, true);
  const off = validateSiteAccess({ emailSignupsOpen: false }, "k").settings;
  assert.equal(off.emailSignupsOpen, false);
});

test("role codes, links and exports are safe", () => {
  assert.equal(suggestRoleCode("Web Developer"), "BX-WEB");
  assert.match(suggestRoleCode("Marketing Lead"), ROLE_CODE_PATTERN);
  assert.equal(
    joinLink("BX-WEB", "CSE Seminar & Expo"),
    "https://www.buildxsvce.me/join/BX-WEB?from=cse-seminar-expo",
  );
  const csv = applicationsCsv([
    {
      id: "1",
      reference: "BXA-1",
      roleId: "r",
      roleCode: "BX-WEB",
      roleTitle: "Web",
      fullName: '=HYPERLINK("x")',
      email: "a@b.co",
      phone: "9000000001",
      rollNumber: "",
      departmentCode: "",
      studyYear: null,
      answers: [{ id: "q1", label: "Why?", value: "=1+1" }],
      source: "",
      stage: "new",
      staffNotes: "",
      emailState: "Confirmed",
      createdAt: "2026-12-29T00:00:00Z",
    },
  ]);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.split("\n")[0].includes("Why?") && csv.includes("'=1+1"));
});

test("only the right staff see launch controls and applications", () => {
  const paths = (role: "super_admin" | "admin" | "hod") =>
    getNavigationForRole({ role }).administration.map((item) => item.path);
  assert.ok(paths("super_admin").includes("/access"));
  assert.ok(!paths("admin").includes("/access") && paths("admin").includes("/applications"));
  assert.ok(!paths("hod").includes("/applications"));
});

test("logos must be our own stored files, and partner links must be https", () => {
  const image = brandImageUrl("brand/abc-1.png");
  const good = { ...DEFAULT_BRANDING, mark: image };
  assert.equal(validateBranding(good).ok, true);
  assert.equal(validateBranding({ ...good, mark: "https://evil.example/brand/a.png" }).ok, false);
  assert.equal(validateBranding({ ...good, mark: `${image}?x=<script>` }).ok, false);
  const partner = { ...DEFAULT_BRANDING.partners[0], link: "javascript:alert(1)" };
  assert.equal(validateBranding({ ...good, partners: [partner] }).ok, false);
});

test("landing content is completed and cleaned, whatever is stored", () => {
  assert.deepEqual(readContent(null), DEFAULT_CONTENT);
  assert.deepEqual(readContent(DEFAULT_CONTENT), DEFAULT_CONTENT);
  const odd = readContent({
    hero: { title: 7, image: "https://evil.example/a.png", text: "" },
    announcement: { visible: true, text: "Hi", linkUrl: "javascript:alert(1)" },
    order: ["team", "team", "nope"],
    contact: { email: "not an email", phone: "" },
  });
  assert.equal(odd.hero.title, DEFAULT_CONTENT.hero.title);
  assert.equal(odd.hero.image, DEFAULT_CONTENT.hero.image);
  assert.equal(odd.hero.text, "");
  assert.equal(odd.announcement.linkUrl, "");
  assert.deepEqual(odd.order, ["team", "steps", "projects", "questions"]);
  assert.equal(odd.contact.email, "contact@buildxsvce.me");
  assert.ok(isSafeLink("/join") && isSafeLink("https://a.b") && !isSafeLink("//evil.example"));
});

test("visitors get one question unless staff choose otherwise", () => {
  assert.equal(readAssistant({}).guestLimit, 1);
  assert.equal(readAssistant({ guestLimit: 999 }).guestLimit, 20);
  assert.equal(readAssistant({ guestLimit: 0 }).guestLimit, 1);
  assert.deepEqual(readAssistant(DEFAULT_ASSISTANT), DEFAULT_ASSISTANT);
});

test("all three apps use the same content rules", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const own = read("./site-content.ts");
  assert.equal(own, read("../../web/src/lib/site-content.ts"));
  assert.equal(own, read("../../portal/src/lib/site-content.ts"));
});
