import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const enginePath = path.resolve(process.cwd(), "form_builder_components/utils/ruleEngine.js");
const source = fs.readFileSync(enginePath, "utf8");
const engineUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const {
  evaluateRule,
  evaluateFormRules,
  resolveNextPageIndex,
  resolveVisiblePageIndex,
  validateFormSchema,
  validatePage,
  collectActiveAnswers,
  getEffectiveFieldState,
} = await import(engineUrl);

const field = (id, key, type = "text") => ({ id, key, type, label: key });
const page = (id, fields = []) => ({ id, title: id, fields });
const rule = (id, action, targetId, conditions, extra = {}) => ({
  id, action, targetId, conditions, logic: "AND", enabled: true,
  targetType: action.endsWith("_page") ? "page" : "field",
  ...extra,
});
const condition = (fieldKey, operator, value = "") => ({ fieldKey, operator, value });

test("AND requires every condition to match; OR requires at least one", () => {
  const fields = { first: field("f1", "first"), second: field("f2", "second") };
  const conditions = [condition("first", "equals", "yes"), condition("second", "equals", "yes")];
  assert.equal(evaluateRule({ conditions, logic: "AND" }, { first: "yes", second: "no" }, fields), false);
  assert.equal(evaluateRule({ conditions, logic: "OR" }, { first: "yes", second: "no" }, fields), true);
});

test("disabled and empty-condition rules never match", () => {
  assert.equal(evaluateRule({ enabled: false, conditions: [condition("x", "equals", "1")] }, { x: "1" }), false);
  assert.equal(evaluateRule({ conditions: [] }, {}), false);
});

test("whitespace-only answers satisfy is_empty", () => {
  assert.equal(evaluateRule({ conditions: [condition("x", "is_empty")] }, { x: "   " }), true);
  assert.equal(evaluateRule({ conditions: [condition("x", "is_not_empty")] }, { x: "   " }), false);
});

test("last matching rule wins for the same visibility property", () => {
  const form = {
    pages: [page("p1", [field("trigger", "trigger"), field("target", "target")])],
    rules: [
      rule("r1", "show", "target", [condition("trigger", "equals", "yes")]),
      rule("r2", "hide", "target", [condition("trigger", "equals", "yes")]),
    ],
  };
  assert.equal(evaluateFormRules(form, { trigger: "yes" }).fields.target.visible, false);
  assert.equal(evaluateFormRules(form, { trigger: "no" }).fields.target.visible, false);
});

test("visibility and enabled state are independent", () => {
  const form = {
    pages: [page("p1", [field("trigger", "trigger"), field("target", "target")])],
    rules: [
      rule("r1", "hide", "target", [condition("trigger", "equals", "yes")]),
      rule("r2", "disable", "target", [condition("trigger", "equals", "yes")]),
    ],
  };
  const state = evaluateFormRules(form, { trigger: "yes" }).fields.target;
  assert.deepEqual(state, { visible: false, enabled: false });
});

test("hidden navigation destinations are not used", () => {
  const pages = [page("p1"), page("p2"), page("p3")];
  assert.equal(resolveNextPageIndex([pages[0], pages[2]], 0, "p2"), 1);
  assert.equal(resolveNextPageIndex([pages[0], pages[2]], 0, "missing"), 1);
});

test("navigation cannot move backwards, stay on the same page, or exceed the last page", () => {
  const pages = [page("p1"), page("p2"), page("p3")];
  assert.equal(resolveNextPageIndex(pages, 1, "p1"), 2);
  assert.equal(resolveNextPageIndex(pages, 1, "p2"), 2);
  assert.equal(resolveNextPageIndex(pages, 2, null), -1);
  assert.equal(resolveNextPageIndex([], 0, null), -1);
});

test("schema validation detects a multi-page navigation cycle", () => {
  const form = {
    pages: [
      page("p1", [field("f1", "a")]),
      page("p2", [field("f2", "b")]),
    ],
    rules: [
      rule("r1", "navigate_page", "p2", [condition("a", "equals", "go")]),
      rule("r2", "navigate_page", "p1", [condition("b", "equals", "back")]),
    ],
  };
  assert.ok(validateFormSchema(form).some((item) => item.code === "navigation_cycle"));
});

test("schema validation reports missing rule IDs and duplicate action errors only once", () => {
  const form = {
    pages: [page("p1", [field("f1", "a")])],
    rules: [{ action: "invalid", targetId: "f1", targetType: "field", conditions: [condition("a", "equals", "x")] }],
  };
  const errors = validateFormSchema(form);
  assert.ok(errors.some((item) => item.code === "duplicate_rule_id"));
  assert.equal(errors.filter((item) => item.code === "unsupported_action").length, 1);
});

test("nested section visibility and enabled state cascade through every ancestor", () => {
  const fields = [
    { id: "outer", type: "section" },
    { id: "inner", type: "section", sectionId: "outer" },
    { id: "answer", key: "answer", type: "text", sectionId: "inner", required: true },
  ];
  const state = { fields: {
    outer: { visible: false, enabled: true },
    inner: { visible: true, enabled: true },
    answer: { visible: true, enabled: true },
  } };
  assert.deepEqual(getEffectiveFieldState(fields[2], fields, state), { visible: false, enabled: true });
  assert.deepEqual(validatePage({ id: "p1", fields }, {}, state), {});
  assert.deepEqual(collectActiveAnswers({ pages: [{ id: "p1", fields }] }, { answer: "kept" }, state), {});
});

test("answers are retained in state but excluded from active submission while a section is hidden", () => {
  const fields = [
    { id: "section", type: "section" },
    { id: "answer", key: "answer", type: "text", sectionId: "section" },
  ];
  const answers = { answer: "preserve this response" };
  const hiddenState = { fields: { section: { visible: false, enabled: true } } };
  const visibleState = { fields: { section: { visible: true, enabled: true } } };
  assert.equal(answers.answer, "preserve this response");
  assert.deepEqual(collectActiveAnswers({ pages: [{ id: "p1", fields }] }, answers, hiddenState), {});
  assert.deepEqual(collectActiveAnswers({ pages: [{ id: "p1", fields }] }, answers, visibleState), answers);
});

test("malformed cyclic section ancestry is safely inactive", () => {
  const fields = [
    { id: "sectionA", type: "section", sectionId: "sectionB" },
    { id: "sectionB", type: "section", sectionId: "sectionA" },
    { id: "answer", key: "answer", type: "text", sectionId: "sectionA" },
  ];
  assert.deepEqual(getEffectiveFieldState(fields[2], fields, null), { visible: false, enabled: false });
});

test("a preserved answer from a hidden source field can still drive another rule", () => {
  const form = {
    pages: [page("p1", [
      field("source", "source"),
      field("target", "target"),
    ])],
    rules: [
      rule("hide-source", "hide", "source", [condition("target", "equals", "hide")]),
      rule("show-target", "show", "target", [condition("source", "equals", "retain")]),
    ],
  };
  const state = evaluateFormRules(form, { source: "retain", target: "hide" });
  assert.equal(state.fields.source.visible, false);
  assert.equal(state.fields.target.visible, true);
});

test("page identity is preserved when an earlier page becomes hidden", () => {
  const previous = [page("p1"), page("p2"), page("p3")];
  const visible = [page("p2"), page("p3")];
  assert.equal(resolveVisiblePageIndex(previous, visible, 1), 0);
});

test("when the active page becomes hidden, the nearest remaining page is selected", () => {
  const previous = [page("p1"), page("p2"), page("p3"), page("p4")];
  const visible = [page("p1"), page("p3"), page("p4")];
  assert.equal(resolveVisiblePageIndex(previous, visible, 1), 1);
  assert.equal(resolveVisiblePageIndex(previous, visible, 3), 2);
});

test("page selection returns -1 when all pages become hidden", () => {
  assert.equal(resolveVisiblePageIndex([page("p1")], [], 0), -1);
});
