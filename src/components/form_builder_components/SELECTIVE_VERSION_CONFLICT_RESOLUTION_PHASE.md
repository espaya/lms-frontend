# Form Builder — Selective Version Conflict Resolution

## Implemented

- Retains the existing server-version preflight check and local recovery safeguards.
- Captures the original server baseline, the user's current local form, and the latest remote form when a version conflict is detected.
- Adds a three-way merge utility:
  - Automatically keeps local-only edits.
  - Automatically keeps server-only edits.
  - Merges independent edits to properties within stable page and field identities.
  - Preserves additions made independently on both sides.
  - Detects overlapping property edits and concurrent ordering changes.
- Displays each overlapping change in the builder with the original, local, and server values.
- Requires an explicit local/server choice for each overlapping change before applying the merge.
- Applies safe non-overlapping merges without requiring unnecessary per-field decisions.
- Sets the latest remote version as the new baseline and leaves merged local differences dirty so the existing autosave flow persists them.
- Keeps a browser recovery copy of the merged result.
- Retains the explicit option to discard local edits and reload the latest server version.

## Important limitations

- This remains client-side conflict handling. The check-then-write race cannot be eliminated without an atomic Laravel/API version precondition.
- The merge relies on stable `id` or `key` values for page/field collections. Arrays without stable identities are treated as a single conflicting value.
- The merge UI has source-level and pure-utility automated tests; manual browser testing with two active administrator sessions is still required.
- No Laravel or Flutter files were changed.

## Verification

- 46 automated tests passed (excluding the legacy `repeatableGroupIntegrity.test.mjs`, which imports a missing root-level `engine.mjs`).
- Six dedicated three-way merge tests cover independent edits, overlapping edits, nested field edits, additions, and concurrent reordering.
