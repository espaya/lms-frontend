import test from "node:test";
import assert from "node:assert/strict";
import {
  ROW_RULE_SCHEMA_VERSION,
  validateRepeatableRowRules,
  evaluateRepeatableRowRule,
} from "../utils/ruleEngine.js";

const group = {
  id: "group-1", key: "dependants", type: "repeatable",
  children: [
    { id: "child-age", key: "age", type: "number" },
    { id: "child-school", key: "school", type: "text" },
    { id: "child-name", key: "name", type: "text" },
  ],
  rowRules: [{
    id: "row-rule-1", enabled: true, logic: "AND",
    conditions: [{ childFieldKey: "age", operator: "greater_or_equal", value: "18" }],
    action: "show", targetChildKey: "school",
  }],
};

test("row-scoped schema version is explicit", () => assert.equal(ROW_RULE_SCHEMA_VERSION, 1));
test("accepts a valid rule whose source and target are children of its parent group", () => {
  assert.deepEqual(validateRepeatableRowRules(group), []);
});
test("evaluates conditions against only the supplied row", () => {
  const rule = group.rowRules[0];
  assert.equal(evaluateRepeatableRowRule(rule, { age: 21 }, group.children), true);
  assert.equal(evaluateRepeatableRowRule(rule, { age: 12 }, group.children), false);
});
test("supports OR and empty operators using existing rule semantics", () => {
  const rule = { ...group.rowRules[0], logic: "OR", conditions: [
    { childFieldKey: "age", operator: "greater_than", value: "20" },
    { childFieldKey: "name", operator: "is_not_empty" },
  ] };
  assert.equal(evaluateRepeatableRowRule(rule, { age: 10, name: "Ama" }, group.children), true);
});
test("rejects source and target references outside the parent group's child schema", () => {
  const invalid = { ...group, rowRules: [{ ...group.rowRules[0],
    targetChildKey: "external_field",
    conditions: [{ childFieldKey: "other_group_child", operator: "equals", value: "x" }],
  }] };
  const codes = validateRepeatableRowRules(invalid).map((error) => error.code);
  assert.ok(codes.includes("invalid_row_rule_target"));
  assert.ok(codes.includes("invalid_row_rule_source"));
});
test("rejects malformed rule collections, operators, actions and duplicate IDs", () => {
  const invalid = { ...group, rowRules: [
    { ...group.rowRules[0], action: "execute", conditions: [{ childFieldKey: "age", operator: "run_code" }] },
    { ...group.rowRules[0] },
  ] };
  const codes = validateRepeatableRowRules(invalid).map((error) => error.code);
  assert.ok(codes.includes("invalid_row_rule_action"));
  assert.ok(codes.includes("invalid_row_rule_operator"));
  assert.ok(codes.includes("invalid_row_rule_id"));
});
test("disabled row rules never match", () => {
  assert.equal(evaluateRepeatableRowRule({ ...group.rowRules[0], enabled: false }, { age: 25 }, group.children), false);
});
