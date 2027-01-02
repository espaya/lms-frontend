import test from "node:test";
import assert from "node:assert/strict";
import { mergeFormVersions } from "../utils/formConflictResolution.js";

test("automatically merges independent top-level edits", () => {
  const base = { title: "Form", description: "Old", pages: [] };
  const local = { title: "My title", description: "Old", pages: [] };
  const remote = { title: "Form", description: "Server description", pages: [] };
  const result = mergeFormVersions(base, local, remote);
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.merged.title, "My title");
  assert.equal(result.merged.description, "Server description");
});

test("reports overlapping scalar edits and applies explicit local choice", () => {
  const base = { title: "Original" };
  const local = { title: "Local title" };
  const remote = { title: "Server title" };
  const first = mergeFormVersions(base, local, remote);
  assert.equal(first.conflicts.length, 1);
  assert.equal(first.conflicts[0].path, "form.title");

  const resolved = mergeFormVersions(base, local, remote, {
    "form.title": "local",
  });
  assert.equal(resolved.merged.title, "Local title");
});

test("merges independently edited fields inside stable page and field identities", () => {
  const base = {
    pages: [{ id: "p1", title: "Page", fields: [
      { id: "f1", key: "name", label: "Name", required: false },
    ] }],
  };
  const local = structuredClone(base);
  local.pages[0].fields[0].label = "Full name";
  const remote = structuredClone(base);
  remote.pages[0].fields[0].required = true;

  const result = mergeFormVersions(base, local, remote);
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.merged.pages[0].fields[0].label, "Full name");
  assert.equal(result.merged.pages[0].fields[0].required, true);
});

test("flags concurrent edits to the same nested field property", () => {
  const base = { pages: [{ id: "p1", title: "Page" }] };
  const local = { pages: [{ id: "p1", title: "My page" }] };
  const remote = { pages: [{ id: "p1", title: "Their page" }] };
  const result = mergeFormVersions(base, local, remote);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].path, "form.pages[p1].title");
});

test("preserves local additions and remote additions to keyed arrays", () => {
  const base = { pages: [{ id: "p1", title: "One" }] };
  const local = { pages: [{ id: "p1", title: "One" }, { id: "p2", title: "Local" }] };
  const remote = { pages: [{ id: "p1", title: "One" }, { id: "p3", title: "Remote" }] };
  const result = mergeFormVersions(base, local, remote);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.merged.pages.map((page) => page.id), ["p1", "p3", "p2"]);
});


test("detects concurrent reordering of the same keyed collection", () => {
  const base = { pages: [
    { id: "p1", title: "One" },
    { id: "p2", title: "Two" },
    { id: "p3", title: "Three" },
  ] };
  const local = { pages: [base.pages[1], base.pages[0], base.pages[2]] };
  const remote = { pages: [base.pages[0], base.pages[2], base.pages[1]] };
  const result = mergeFormVersions(base, local, remote);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].path, "form.pages.$order");

  const resolved = mergeFormVersions(base, local, remote, {
    "form.pages.$order": "local",
  });
  assert.deepEqual(resolved.merged.pages.map((page) => page.id), ["p2", "p1", "p3"]);
});
