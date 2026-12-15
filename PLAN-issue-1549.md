# Plan: Handle missing documents in `getDocByKey`

## Original issue

The Foxx service's `store.getDocByKey()` helper is written as though
`db._document(id)` returns `null` when the requested document is absent. In
ArangoDB, `db._document()` instead throws a document-not-found error with
error number 1202. This bypasses the helper's null/visibility logic and callers'
missing-document handling.

One observed case occurs while ingesting an execution event whose `planKey`
does not identify an existing execution plan. The lookup in
`storeExecutionEvent()` fails before its explicit missing-plan check can run,
so ArangoDB's exception escapes the service and is logged as a 404.

## Reason for the change

Translate only ArangoDB's document-not-found error into the `null` result that
`getDocByKey()` and its callers expect. This lets callers handle absent
documents deliberately, while ensuring unrelated database errors still
propagate rather than being hidden. For event ingestion, a missing referenced
execution plan should be reported as an intentional HTTP 404 instead of an
unhandled server error.

## Proposed changes

1. Update `store.getDocByKey()` to catch error 1202 and return `null`; rethrow
   all other errors.
2. Preserve the existing transaction-visibility check for found documents.
3. Ensure event ingestion responds with HTTP 404 when its referenced execution
   plan is absent, while leaving broader transaction handling unchanged.
4. Add focused tests covering missing-document conversion, propagation of
   unrelated errors, transaction visibility, and execution-event behavior.
5. Run the focused Foxx service tests and applicable lint/build checks.

## Scope notes

- The repository currently has no dedicated tests for `store`; add focused
  coverage following the existing Jest/TypeScript test patterns.
- Do not change unrelated transaction semantics or suppress other ArangoDB
  errors.
