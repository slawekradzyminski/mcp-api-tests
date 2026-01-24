# Increment 06: Resources, Prompts, and Tests

Branch: `increment06-resources-prompts-tests`

## Goal
Add `api-docs` resource, an exploratory prompt, and test coverage including optional E2E.

## Theory
- Resources expose reference data to agents without requiring tools.
- Prompts guide agents to use tools safely and consistently.
- Tests lock in behavior and make regressions obvious.

## Scope (new functionality)
- `api-docs` resource reading from `MCP_API_TEST_DOCS_PATH`.
- `exploratory-api-plan` prompt that references the resource and tools.
- Unit tests for config, tool runtime, and handlers.
- Optional E2E tests against a running app on `http://localhost:4001`.

## Files touched
- `src/toolHandlers.ts`
- `src/apiTestingServer.ts`
- `test/*.test.ts`
- `test/e2e/*.e2e.test.ts`

## Acceptance criteria
- `api-docs` returns file contents or a helpful error message when unset.
- `exploratory-api-plan` prompt embeds base URL and focus areas.
- Unit tests pass with `npm test`.
- E2E tests pass when the demo app is running and allowlist includes localhost.

## Notes for learners
- Keep prompt outputs short and action-oriented.
- Avoid hard-coding URLs; prefer config and relative paths.

## Suggested verification
- `npm test`
- `MCP_API_TEST_ALLOWED_HOSTS="localhost:4001" MCP_API_TEST_BASE_URL="http://localhost:4001" npm run test:e2e`

## Reference alignment checklist
- `api-docs` resource reads from `MCP_API_TEST_DOCS_PATH` and returns helpful text if unset or unreadable.
- `exploratory-api-plan` prompt mentions base URL and suggests using the API tools.
- E2E tests exercise API docs plus auth flows (sign in + sign up) against the demo app.
- Keep prompt output concise and action-oriented.
