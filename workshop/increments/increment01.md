# Increment 01: Bootstrap the MCP Server

Branch: `increment01-bootstrap`

## Goal
Create a minimal MCP server process that starts and listens on HTTP, with configuration wired from environment variables.

## Theory
- MCP servers expose tools/resources over transport layers; HTTP transport is common for local dev.
- A clean bootstrap separates runtime configuration from server instantiation.
- Environment-based configuration makes deployments reproducible.

## Scope (new functionality)
- Runtime config loader with required/optional env vars.
- Basic MCP server instance with logging capability.
- Express app that listens on `MCP_HOST`/`MCP_PORT`.

## Files touched
- `src/apiTestingServer.ts`
- `src/config.ts`

## Acceptance criteria
- Running `npm run server` starts an HTTP server.
- Logs warn if `MCP_API_TEST_ALLOWED_HOSTS` is missing or empty.
- Logs include the bound host/port.

## Notes for learners
- Do not implement any tools yet.
- Keep config parsing and validation isolated.

## Suggested verification
- `npm run server` with and without `MCP_API_TEST_ALLOWED_HOSTS`.

## Reference alignment checklist
- Match the reference defaults for host/port and env parsing.
- Log a warning when `MCP_API_TEST_ALLOWED_HOSTS` is missing or empty (exact phrasing can differ).
- Keep config parsing isolated in `src/config.ts`, and keep server bootstrap minimal.
