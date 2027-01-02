import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const enginePath = path.resolve(process.cwd(), "form_builder_components/utils/ruleEngine.js");
const source = fs.readFileSync(enginePath, "utf8");
const engineUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const { getRepeatableRowFieldState, collectActiveRepeatableRowAnswers, collectActiveAnswers, validatePage } = await import(engineUrl);

const group = {
  id: "group", key: "dependants", type: "repeatable", minItems: 0, maxItems: 5,
  children: [
    { id: "age-id", key: "age", type: "number", required: true },
    { id: "school-id", key: "school", type: "text", required: true },
    { id: "notes-id", key: "notes", type: "text" },
  ],
  rowRules: [
    { id: "show-school", logic: "AND", conditions: [{ childFieldKey: "age", operator: "greater_or_equal", value: 18 }], action: "show", targetChildKey: "school" },
    { id: "disable-notes", logic: "AND", conditions: [{ childFieldKey: "age", operator: "less_than", value: 18 }], action: "disable", targetChildKey: "notes" },
  ],
};

test("row rules evaluate independently for each row", () => {
  const adult = getRepeatableRowFieldState(group, { age: "20" });
  const minor = getRepeatableRowFieldState(group, { age: "12" });
  assert.equal(adult.school.visible, true);
  assert.equal(minor.school.visible, false);
  assert.equal(adult.notes.enabled, true);
  assert.equal(minor.notes.enabled, false);
});

test("hidden and disabled children are excluded from active row answers", () => {
  assert.deepEqual(
    collectActiveRepeatableRowAnswers(group, { age: "12", school: "Hidden", notes: "Draft" }),
    { age: "12" },
  );
});

test("hidden and disabled nested required fields do not block repeatable validation", () => {
  const page = { id: "p", fields: [group] };
  const errors = validatePage(page, { dependants: [{ age: "12", school: "", notes: "Draft" }] });
  assert.deepEqual(errors, {});
});

test("active nested required fields still block validation", () => {
  const page = { id: "p", fields: [group] };
  const errors = validatePage(page, { dependants: [{ age: "20", school: "" }] });
  assert.ok(errors.dependants?.length);
});

test("submission filters inactive child values but preserves active rows", () => {
  const form = { pages: [{ id: "p", fields: [group] }] };
  const answers = { dependants: [{ age: "12", school: "Hidden", notes: "Draft" }, { age: "20", school: "University", notes: "Active" }] };
  const active = collectActiveAnswers(form, answers);
  assert.deepEqual(active.dependants, [{ age: "12" }, { age: "20", school: "University", notes: "Active" }]);
});

test("full form schema validation rejects malformed row-scoped rules", async () => {
  const { validateFormSchema } = await import(engineUrl);
  const malformed = { ...group, rowRules: [{ id: "bad", action: "explode", targetChildKey: "missing", conditions: [] }] };
  const errors = validateFormSchema({ pages: [{ id: "p", fields: [malformed] }] });
  assert.ok(errors.some((error) => error.code === "invalid_row_rule_action"));
  assert.ok(errors.some((error) => error.code === "invalid_row_rule_target"));
  assert.ok(errors.some((error) => error.code === "missing_row_rule_conditions"));
});
