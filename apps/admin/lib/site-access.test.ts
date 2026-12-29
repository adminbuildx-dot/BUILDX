import assert from "node:assert/strict";
import test from "node:test";
import { applicationsCsv, joinLink, suggestRoleCode, ROLE_CODE_PATTERN } from "./applications";
import { DEFAULT_BRANDING, brandImageUrl, validateBranding } from "./branding";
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
