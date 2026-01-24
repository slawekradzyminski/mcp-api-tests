# Increment 03: API Request Tool + Allowlist

Branch: `increment03-api-request`

## Goal
Introduce `api.request` with allowlisted outbound HTTP and base URL support.

## Theory
- Outbound allowlists are a safety boundary: every request must be vetted.
- Relative URLs help keep tests environment-agnostic.
- Request timeouts and body size limits prevent runaway calls.

## Scope (new functionality)
- Core HTTP request function with URL resolution and allowlist checks.
- Input schema for `api.request`.
- Tool registration and response summary.

## Files touched
- `src/apiTestingTools.ts`
- `src/schemas.ts`
- `src/toolRuntime.ts`
- `src/toolHandlers.ts`
- `src/config.ts`

## Acceptance criteria
- `api.request` rejects non-allowlisted hosts.
- Relative URLs require `MCP_API_TEST_BASE_URL`.
- Response includes status, headers, body text, and timing.
- Config supports timeout and max body bytes.

## Notes for learners
- Normalize headers and handle JSON response parsing carefully.
- Keep request logic independent of MCP-specific types.

## Suggested verification
- Unit tests for URL building and allowlist behavior.
- Manual call through MCP client to `api.request`.

## Reference alignment checklist
- Input supports: `method`, `url`, optional `headers`, optional `query`, optional `body`,
  optional per-request `timeoutMs`, and `followRedirects`.
- Relative URLs require `MCP_API_TEST_BASE_URL`; absolute URLs must be http/https.
- Allowlist must accept either `host:port` or bare `hostname`.
- Response summary includes: `status`, `ok`, `headers`, `bodyText`, `bodyJson` (when JSON),
  `timingMs`, `url`, `method`, and `bodyBytes`.
- Enforce max body bytes and request timeout from config defaults.
