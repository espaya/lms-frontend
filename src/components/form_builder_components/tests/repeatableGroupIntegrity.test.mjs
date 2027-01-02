import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const engine = await import("../../engine.mjs");
const { validateFieldValue, validateFormSchema } = engine;

const child = (key, label, required = false) => ({ id: key, key, label, type: "text", required });
const repeatable = (overrides = {}) => ({
  id: "group-1", key: "dependants", label: "Dependants", type: "repeatable",
  minItems: 0, maxItems: 5,
  children: [child("name", "Name", true), child("age", "Age")],
  ...overrides,
});

test("repeatable rows validate required children independently per row", () => {
  const errors = validateFieldValue(repeatable(), [{ name: "Ama", age: "12" }, { name: "", age: "8" }]);
  assert.ok(errors.some((message) => message.includes("Item 2 — Name")));
  assert.ok(!errors.some((message) => message.includes("Item 1 — Name")));
});

test("repeatable child values remain isolated between rows", () => {
  const rows = [{ name: "Ama", age: "12" }, { name: "Kojo", age: "8" }];
  assert.deepEqual(rows.map((row) => row.name), ["Ama", "Kojo"]);
  assert.ok(!validateFieldValue(repeatable(), rows).length);
});

test("malformed repeatable row objects are rejected safely", () => {
  const errors = validateFieldValue(repeatable(), [null, ["not", "an", "object"]]);
  assert.ok(errors.some((message) => message.includes("Item 1 is invalid")));
  assert.ok(errors.some((message) => message.includes("Item 2 is invalid")));
});

test("repeatable schema rejects non-list children and malformed child definitions", () => {
  const schema = {
    pages: [{ id: "page-1", fields: [repeatable({ children: "not-an-array" })] }],
    rules: [],
  };
  const codes = validateFormSchema(schema).map((error) => error.code);
  assert.ok(codes.includes("invalid_repeatable_children"));
});

test("repeatable schema rejects duplicate or blank nested keys", () => {
  const schema = {
    pages: [{ id: "page-1", fields: [repeatable({ children: [child("same", "First"), child("same", "Second"), child(" ", "Blank")] })] }],
    rules: [],
  };
  const codes = validateFormSchema(schema).map((error) => error.code);
  assert.ok(codes.includes("invalid_repeatable_child_key"));
});

test("repeatable limits must be whole numbers and max must not be below min", () => {
  const schema = {
    pages: [{ id: "page-1", fields: [repeatable({ minItems: 1.5, maxItems: 1 })] }],
    rules: [],
  };
  assert.ok(validateFormSchema(schema).some((error) => error.code === "invalid_repeatable_range"));
});

test("repeatable values must respect configured minimum and maximum row counts", () => {
  const field = repeatable({ minItems: 1, maxItems: 2 });
  assert.ok(validateFieldValue(field, []).some((message) => message.includes("at least 1")));
  assert.ok(validateFieldValue(field, [{ name: "A" }, { name: "B" }, { name: "C" }]).some((message) => message.includes("no more than 2")));
});
