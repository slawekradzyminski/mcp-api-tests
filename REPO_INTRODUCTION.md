# Repository Introduction (Workshop Starter)

This repository is a **workshop starter** for building an MCP (Model Context Protocol) API testing server. The `main` branch is intentionally minimal so learners can implement features incrementally. Each increment branch (`increment01-*`, `increment02-*`, etc.) contains a reference implementation for that step.

## Starting Point (main branch)

The `main` branch includes only:

- A minimal Express server with a placeholder `/mcp` endpoint in `src/apiTestingServer.ts`.
- Workshop documentation in `workshop/`.
- A starter test (`test/starter.test.ts`) so `npm test` passes.

This means **increment01 is the first real implementation step**: learners will build a minimal MCP server bootstrap and environment configuration.

## What is built in increment01

Increment01 is the first functional slice of the system. It introduces:

1. A runtime configuration module that reads MCP host/port and the API allowlist from environment variables.
2. A minimal MCP server bootstrap that starts an Express HTTP server and exposes `/mcp` (still without MCP transport handlers).
3. A warning if `MCP_API_TEST_ALLOWED_HOSTS` is empty.
4. Basic unit tests for config parsing and defaults.

In short: **a real server process with config parsing**, but no MCP transports/tools yet.

## Increment Theory and MCP Internals (overview)

This section summarizes the theory you should understand at each increment and how it maps to MCP internals.

### Increment01 — Bootstrap + Config

**Goal:** Start an HTTP server and load runtime configuration.

**MCP internals referenced:**
- MCP servers are processes that expose tools/resources/prompts over a transport. At this stage we only stand up the process and HTTP endpoint; no MCP transport is bound yet.
- A transport is required for the MCP server to speak JSON-RPC; that comes next.

**Why it matters:**
- MCP servers are long‑lived processes; env-based configuration makes them portable and repeatable.
- Starting with config parsing helps enforce safe defaults (like allowlists) before any tool calls exist.

### Increment02 — HTTP Transport + Sessions

**Goal:** Wire MCP HTTP transport and session lifecycle.

**MCP internals referenced:**
- MCP over HTTP uses a sessioned, streamable transport. The transport instance handles JSON‑RPC requests and streaming responses.
- The MCP SDK binds a `McpServer` to a `StreamableHTTPServerTransport`. The transport owns a `sessionId`.
- Session IDs allow a client to resume the same MCP session across multiple HTTP requests (POST/GET/DELETE).

**Why it matters:**
- MCP sessions are the boundary for per-client state (auth headers, cached docs, etc.).
- Transport wiring is the backbone that allows tools to be invoked.

### Increment03 — `api.request` + Allowlist

**Goal:** Add the first tool to make safe outbound HTTP requests.

**MCP internals referenced:**
- Tools are registered on `McpServer` with input/output schemas; the SDK uses JSON Schema-like definitions (via Zod) to validate arguments.
- Tool execution returns a `CallToolResult` with human-readable text and structured data.

**Why it matters:**
- The allowlist prevents the model from calling arbitrary endpoints; it is the key safety boundary.
- Relative URL support encourages environment-agnostic tests by anchoring to `MCP_API_TEST_BASE_URL`.

### Increment04 — `api.assert` + JSON Pointers

**Goal:** Add deterministic response assertions.

**MCP internals referenced:**
- Tools can be chained: one tool returns structured data, another tool consumes it.
- The MCP client can pass previous tool outputs directly into subsequent tool calls.

**Why it matters:**
- Assertions convert free-form HTTP responses into testable outcomes.
- JSON Pointer (RFC 6901) is a stable, minimal selector that avoids heavy JSONPath dependencies.

### Increment05 — Collections + Session Auth

**Goal:** Execute multi-step flows and persist auth headers per session.

**MCP internals referenced:**
- MCP sessions are the correct scope for per-client state (auth headers).
- Tool handlers can read the `sessionId` from the tool call `extra` argument.

**Why it matters:**
- API testing is typically multi-step: sign in, capture token, call protected routes.
- Session-scoped auth avoids leaking credentials across concurrent MCP clients.

### Increment06 — Resources + Prompts + E2E

**Goal:** Provide docs to the agent and a guided exploratory prompt, and add end-to-end tests.

**MCP internals referenced:**
- MCP resources allow a server to expose static or file-backed content to clients.
- MCP prompts provide reusable instruction templates for tool usage.

**Why it matters:**
- `api-docs` reduces hallucination and anchors the agent in the real API surface.
- Prompts teach correct tool usage patterns and safety constraints.
- E2E tests validate the MCP server against a real app.

## How to proceed

1. Start from `main`.
2. Implement increment01 to reach the state of `increment01-bootstrap`.
3. Continue sequentially through increments.
4. Use `npm test` and `npm run typecheck:strict` at each step to validate progress.
