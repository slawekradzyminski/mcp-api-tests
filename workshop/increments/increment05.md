# Increment 05: Collections and Session Auth

Branch: `increment05-collections-auth`

## Goal
Enable multi-step collections and persistent auth headers per MCP session.

## Theory
- Collections model real API flows: login → use token → verify data.
- Session-scoped auth avoids leaking credentials between concurrent MCP clients.

## Scope (new functionality)
- `api.collection.run` tool with optional continue-on-error behavior.
- `api.auth.set` and `api.auth.clear` tools backed by session store.

## Files touched
- `src/apiTestingTools.ts`
- `src/schemas.ts`
- `src/sessionStore.ts`
- `src/toolHandlers.ts`

## Acceptance criteria
- Collection returns per-step response and assertion results.
- If `continueOnError` is false, failures stop execution.
- Auth headers set once apply to subsequent `api.request` and collection steps.
- Clearing auth removes either specific headers or all.

## Notes for learners
- Normalize header keys to lowercase for consistent matching.
- Keep collection result deterministic even on failure.

## Suggested verification
- Unit tests for collections with and without continue-on-error.
- Unit tests for auth header persistence.

## Reference alignment checklist
- Collections accept `steps[]` with optional `name`, `request`, and optional `assert`.
- Request input supports `query`, per-request `timeoutMs`, and `followRedirects`.
- Collection results include per-step request/response/assert and an overall `pass`.
- `continueOnError=false` stops at the first failing step; `true` continues and still returns a deterministic summary.
- Auth headers are normalized to lowercase and merged with per-request headers.
