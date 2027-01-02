# Form Builder — Version Conflict Protection

## Implemented

- Existing forms are checked against the latest Laravel record immediately before autosave, manual draft save, and publish.
- The fetched editable schema and form metadata are normalized through the existing API/version helpers and compared with the server baseline captured when the form was loaded.
- If the remote version differs, the editor pauses autosave, disables manual save and publish, and preserves local edits in the existing browser recovery copy.
- The conflict banner offers an explicit reload of the latest server version. The reload flow retains the existing recovery prompt, so local work is not silently discarded.
- New form creation is unaffected because it has no prior server baseline.

## Important limitation

This is client-side stale-version detection, not an atomic optimistic-concurrency guarantee. Another administrator could still save in the small interval between the preflight GET and this client's write request. Fully preventing that race requires backend support such as an ETag/`If-Match`, a version column checked transactionally, or an equivalent conditional update endpoint. No Laravel/API contract was changed in this phase.

## Verification

- FormBuilder JSX transpilation passed.
- 40 existing automated tests passed.
- The legacy `repeatableGroupIntegrity.test.mjs` remains excluded because it imports a missing root-level `engine.mjs`.
- Manual multi-session browser/API testing remains required.
