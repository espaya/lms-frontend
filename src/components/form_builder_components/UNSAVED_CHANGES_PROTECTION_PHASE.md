# Unsaved Changes Protection Phase

## Scope
This phase strengthens the Form Builder's existing unsaved-change protection without changing Laravel APIs or the persisted form schema.

## Behaviour
- The existing `beforeunload` guard continues to warn on refresh, tab close, and full-page navigation when the current form differs from its last verified server baseline.
- A document-level capture handler guards ordinary same-tab anchor navigation, including React Router links, when the form is dirty.
- History API pushState/replaceState calls are guarded, covering programmatic same-origin route changes that use the browser history API.
- Browser Back/Forward popstate transitions are guarded in the capture phase; cancelled transitions are reversed without allowing the router's bubble-phase listener to commit the destination.
- The user can cancel navigation and remain in the builder, or confirm leaving.
- The existing per-form local-storage recovery copy is retained when leaving; the navigation warning explicitly explains that it is a recovery copy, not a database save.
- New-tab, modified-click, download, cross-origin, same-URL, and explicitly opted-out links are not blocked.
- Existing explicit draft-reset confirmation remains in place.

## Important limits
- Programmatic navigation is guarded when the router uses the browser History API methods after this component's guard is installed. A router or application that cached the native methods before installation, or uses a separate navigation mechanism, may bypass this guard.
- Browser Back/Forward handling relies on capture-phase `popstate` ordering and compensating `history.go(1)` when the user cancels. It must be manually verified with the application's actual React Router mode and browser history stack.
- Preview and settings dialogs are not treated as destructive navigation: closing a read-only preview does not discard form edits.
- Browser automation and manual navigation tests are still required.

## Verification
- 40 existing Node tests passed.
- The FormBuilder JSX source passed TypeScript JSX transpilation.
- No backend or Flutter files were changed.
