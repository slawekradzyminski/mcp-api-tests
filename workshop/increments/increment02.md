# Increment 02: HTTP Transport and Session Management

Branch: `increment02-http-transport`

## Goal
Add MCP HTTP transport handlers and create per-session state.

## Theory
- MCP over HTTP uses long-lived transport sessions that must be managed server-side.
- Session state allows tools to keep context across calls without global data.

## Scope (new functionality)
- HTTP handlers for MCP POST/GET/DELETE.
- Session store with `ensure/get` operations.
- Transport registry keyed by session ID.

## Files touched
- `src/httpHandlers.ts`
- `src/sessionStore.ts`
- `src/apiTestingServer.ts`

## Acceptance criteria
- POST `/mcp` initializes a transport session and stores it.
- GET `/mcp` streams responses for the active session.
- DELETE `/mcp` terminates a session cleanly.
- Session store retains auth headers map per session.

## Notes for learners
- Keep handler logic narrow: create transport, bind session, delegate to MCP SDK.
- Avoid mixing tool logic here.

## Suggested verification
- Unit tests for session store.
- Manual curl against `/mcp` showing session creation and cleanup.

## Reference alignment checklist
- Use Streamable HTTP transport (`StreamableHTTPServerTransport`) with POST/GET/DELETE handlers.
- Keep a transport registry keyed by session ID and clean it up on transport close.
- Ensure session state includes an auth headers map (even if unused yet).
- Validate session ID presence for GET/DELETE and respond with 400 on missing/invalid.
