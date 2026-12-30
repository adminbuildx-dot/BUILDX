import assert from "node:assert/strict";
import test from "node:test";
import { checkDetails, graduationYear, needsDetails } from "../student-details";

const full = { role: "student", roll_number: "22ABC00001", department_code: "CSE", study_year: 2 };

test("students are asked until all three details are there", () => {
  assert.equal(needsDetails(full), false);
  assert.equal(needsDetails({}), true);
  for (const key of ["roll_number", "department_code", "study_year"]) {
    assert.equal(needsDetails({ ...full, [key]: null }), true, key);
  }
  assert.equal(needsDetails({ ...full, roll_number: "  " }), true);
});

test("staff are never asked", () => {
  for (const role of ["admin", "super_admin", "hod", "principal"]) {
    assert.equal(needsDetails({ role }), false, role);
  }
});

test("details are checked before saving", () => {
  const good = { rollNumber: "22ABC00001", departmentCode: "CSE", studyYear: "2" };
  assert.deepEqual(checkDetails(good), {});
  assert.deepEqual(
    Object.keys(checkDetails({ rollNumber: "", departmentCode: "", studyYear: "" })),
    ["rollNumber", "departmentCode", "studyYear"],
  );
  for (const rollNumber of ["ab", "none", "22 ABC", "<b>1</b>"]) {
    assert.ok(checkDetails({ ...good, rollNumber }).rollNumber, rollNumber);
  }
  for (const studyYear of ["0", "5", "2.5", "x"]) {
    assert.ok(checkDetails({ ...good, studyYear }).studyYear, studyYear);
  }
});

test("graduation follows the academic year", () => {
  assert.equal(graduationYear(1, new Date(2026, 11, 30)), 2030);
  assert.equal(graduationYear(1, new Date(2027, 2, 1)), 2030);
  assert.equal(graduationYear(4, new Date(2027, 2, 1)), 2027);
});
