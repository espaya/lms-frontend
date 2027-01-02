# FirstAccess LMS — Repeatable Row-Scoped Conditional Schema

**Schema version:** `1`  
**Status:** Contract definition and React preview runtime support. Row-scoped visibility, enabled state, validation, and active-answer filtering are implemented in the frontend previews.

## Scope

A row-scoped rule belongs to exactly one repeatable parent field and is stored in that field's `rowRules` array. Every condition and target resolves against that parent's `children` schema. At runtime, the rule is evaluated separately for each row, using only that row's answer object.

This deliberately prevents a row rule from reading another row, a top-level field, or a child of another repeatable group.

## Canonical shape

```json
{
  "id": "row-rule-1",
  "enabled": true,
  "logic": "AND",
  "conditions": [
    {
      "childFieldKey": "age",
      "operator": "greater_or_equal",
      "value": "18"
    }
  ],
  "action": "show",
  "targetChildKey": "school"
}
```

Stored on the repeatable field:

```json
{
  "id": "group-1",
  "key": "dependants",
  "type": "repeatable",
  "children": [
    { "id": "child-age", "key": "age", "type": "number" },
    { "id": "child-school", "key": "school", "type": "text" }
  ],
  "rowRules": [
    {
      "id": "row-rule-1",
      "enabled": true,
      "logic": "AND",
      "conditions": [
        { "childFieldKey": "age", "operator": "greater_or_equal", "value": "18" }
      ],
      "action": "show",
      "targetChildKey": "school"
    }
  ]
}
```

## Contract

- `id`: unique, non-empty rule identifier within the parent group's `rowRules`.
- `enabled`: optional boolean; omitted means enabled.
- `logic`: `AND` or `OR`; omitted means `AND`.
- `conditions`: one or more conditions.
- `childFieldKey`: stable `key` of a child in this repeatable group's `children`.
- `operator`: one of the existing shared `RULE_OPERATORS`.
- `value`: comparison value; omitted for `is_empty` and `is_not_empty`.
- `action`: `show`, `hide`, `enable`, or `disable`.
- `targetChildKey`: stable `key` of a child in this same group.

## Runtime semantics to share across React, Laravel and Flutter

1. Evaluate each row independently. The evaluation input is the row object, not the full form answer map.
2. Resolve condition and target keys only against the owning group's direct child schema.
3. Use the same operator behavior and AND/OR semantics as top-level conditional rules.
4. A row rule may change the state of its target child only within that row.
5. If multiple matching row rules affect the same child property, preserve stored order: the last matching rule is authoritative. Visibility and enabled state are independent properties.
6. A hidden or disabled child is omitted from active row answers. Its stored draft value may remain in local editing state, but must not be treated as an active submitted value.
7. Hidden or disabled children do not block row validation. Visible and enabled children use the existing field validation rules.
8. A row rule must not change the number/order of rows or the repeatable parent's own `minItems`/`maxItems` constraints.
9. No arbitrary expressions, scripts, dynamic property paths, cross-row references, or cross-group references are permitted.
10. Unknown schema versions, malformed rules, missing child references, unsupported operators/actions, or duplicate rule IDs must fail schema validation; do not silently reinterpret them.

## Implementation boundary

This update adds the schema contract, frontend schema validation, and a pure row-local condition evaluator. It applies row rules independently in the React preview surfaces. Hidden and disabled nested child values are omitted from active preview answers and skipped during nested required-field validation; their draft values remain in local row state while editing. It does not modify Laravel or Flutter, and it does not change persisted top-level rules. Those platforms should consume this exact contract in a later coordinated implementation.
