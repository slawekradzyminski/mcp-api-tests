# MCP API Testing Server Workshop

This workshop builds the MCP API testing server incrementally. The current `main` branch is the **working reference** (final state). Each increment lives on its own branch, adding a small slice of functionality with its own tests.

## End goal

By the final increment, learners will have a production-ready MCP API testing server that:

- Exposes MCP tools for API requests, assertions, collections, and session auth.
- Enforces an outbound allowlist and safe defaults (timeouts, body size limits).
- Provides an `api-docs` resource and an exploratory prompt.
- Is covered by unit tests and optional E2E tests against a demo app.

## Increment branches (in order)

1. `increment01-bootstrap`
2. `increment02-http-transport`
3. `increment03-api-request`
4. `increment04-assertions`
5. `increment05-collections-auth`
6. `increment06-resources-prompts-tests`

## How to use this workshop

- Start from `increment01-bootstrap` and progress sequentially.
- Each increment contains its own acceptance criteria and theory.
- Each increment adds tests (or refines existing ones) and should keep `npm test` and `npm run typecheck:strict` passing for that branch.
- Compare each branch to `main` to see the final shape.

See `workshop/increments/increment01.md` to begin.
