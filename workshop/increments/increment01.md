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
- Running `pnpm run server` starts an HTTP server.
- Missing required env (`MCP_API_TEST_ALLOWED_HOSTS`) fails fast with a clear error.
- Logs include the bound host/port.

## Notes for learners
- Do not implement any tools yet.
- Keep config parsing and validation isolated.

## Suggested verification
- `pnpm run server` with and without `MCP_API_TEST_ALLOWED_HOSTS`.
