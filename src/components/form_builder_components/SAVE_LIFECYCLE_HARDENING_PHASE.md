# Save Lifecycle Hardening — Phase

## Scope
Frontend-only hardening of the Form Builder save and publish lifecycle. No Laravel,
API endpoint, database, or Flutter changes are included.

## Changes
- Added a synchronous persistence-operation lock shared by Save Draft and Publish.
  This blocks duplicate clicks before React has rendered the disabled button state
  and prevents save/publish requests from overlapping.
- Captured the exact API schema and metadata at the start of each operation.
  The request and persistence verification now use that same immutable submission
  snapshot even if the user continues editing while the request is in flight.
- Preserved the existing dirty-state behaviour: after a successful save, the
  saved snapshot becomes the baseline; edits made during the request remain dirty.
- Recovery data is still cleared only when the same editing session is open and
  its current form exactly matches the successfully verified saved snapshot.
- Failed or interrupted saves do not clear the recovery copy.
- Session checks continue to prevent an older request from changing the UI for a
  different form.

## Verification
- 40 existing automated Node tests passed.
- `FormBuilder.jsx` passed JSX transpilation using the installed TypeScript parser.
- No browser/API integration test was run in this environment.

## Debounced autosave extension
- Added a 1.8-second debounce for edits to existing server-backed forms only.
  New forms remain browser-recovery drafts until the user explicitly creates them.
- Autosave uses the same Laravel draft, metadata update, and refreshed-record
  verification sequence as manual saving.
- Autosave shares the synchronous persistence lock with manual Save Draft and
  Publish, and captures an immutable schema/metadata snapshot.
- Edits made while autosave is in flight remain dirty and are picked up by a
  subsequent debounce; a successful save only advances the baseline to the
  exact snapshot that was verified.
- Failed autosaves retain the browser recovery copy and expose an explicit
  Retry autosave action. Further edits also schedule a fresh attempt.
- No backend/API contract or Flutter changes.
