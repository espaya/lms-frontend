import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const enginePath = path.resolve(process.cwd(), "form_builder_components/utils/ruleEngine.js");
const source = fs.readFileSync(enginePath, "utf8");
const engineUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const { evaluateFormRules, getEffectiveFieldState, validatePage, collectActiveAnswers } = await import(engineUrl);

const condition = (fieldKey, operator, value) => ({ fieldKey, operator, value });
const field = (id, key, type = "text", extra = {}) => ({ id, key, type, label: key || id, ...extra });
const page = (id, fields) => ({ id, fields });

test("answer changes recompute conditional visibility without deleting stored answers", () => {
  const form = {
    pages: [page("p1", [
      field("choice", "choice"),
      field("dependent", "dependent", "text", { required: true }),
    ])],
    rules: [{
      id: "r1", enabled: true, action: "show", targetType: "field", targetId: "dependent",
      logic: "AND", conditions: [condition("choice", "equals", "show")],
    }],
  };
  const answers = { choice: "hide", dependent: "previous response" };
  const hiddenState = evaluateFormRules(form, answers);
  assert.equal(hiddenState.fields.dependent.visible, false);
  assert.equal(answers.dependent, "previous response");
  assert.deepEqual(validatePage(form.pages[0], answers, hiddenState), {});

  const shownState = evaluateFormRules(form, { ...answers, choice: "show" });
  assert.equal(shownState.fields.dependent.visible, true);
  assert.deepEqual(collectActiveAnswers(form, answers, shownState), answers);
});

test("nested section ancestry is respected by preview validation", () => {
  const fields = [
    field("outer", null, "section"),
    field("inner", null, "section", { sectionId: "outer" }),
    field("required", "required", "text", { required: true, sectionId: "inner" }),
  ];
  const state = { fields: {
    outer: { visible: true, enabled: true },
    inner: { visible: false, enabled: true },
    required: { visible: true, enabled: true },
  } };
  assert.deepEqual(validatePage(page("p1", fields), {}, state), {});
});

test("a disabled nested parent excludes descendants from active answers", () => {
  const fields = [
    field("outer", null, "section"),
    field("inner", null, "section", { sectionId: "outer" }),
    field("answer", "answer", "text", { sectionId: "inner" }),
  ];
  const form = { pages: [page("p1", fields)] };
  const answers = { answer: "retain me" };
  const state = { fields: { outer: { visible: true, enabled: false } } };
  assert.deepEqual(collectActiveAnswers(form, answers, state), {});
  assert.equal(answers.answer, "retain me");
});

test("field-level hide removes the field from active answers but not from answer state", () => {
  const fields = [field("trigger", "trigger"), field("dependent", "dependent")];
  const form = { pages: [page("p1", fields)] };
  const answers = { trigger: "yes", dependent: "saved value" };
  const state = { fields: { dependent: { visible: false, enabled: true } } };
  assert.deepEqual(collectActiveAnswers(form, answers, state), { trigger: "yes" });
  assert.equal(answers.dependent, "saved value");
});
