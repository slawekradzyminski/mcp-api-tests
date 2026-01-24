# MCP API Testing Server

Minimal MCP server for agentic API testing with an outbound allowlist. This package keeps only the files needed for the API testing use case.

## Quickstart

```bash
pnpm install
export MCP_API_TEST_ALLOWED_HOSTS="127.0.0.1,api.internal.example.com"
export MCP_API_TEST_BASE_URL="http://127.0.0.1:4001"
export MCP_API_TEST_DOCS_PATH="/absolute/path/to/api-docs.json"
pnpm run server
```

## Environment variables

- `MCP_API_TEST_ALLOWED_HOSTS` (required) – comma-separated hostnames (optionally host:port) allowed for `api.request`.
- `MCP_API_TEST_BASE_URL` – base URL used for relative request paths.
- `MCP_API_TEST_TIMEOUT_MS` – request timeout (default 20000).
- `MCP_API_TEST_MAX_BODY_BYTES` – max response body size (default 1048576).
- `MCP_API_TEST_ALLOWED_METHODS` – comma-separated methods (default `GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS`).
- `MCP_API_TEST_DOCS_PATH` – file path for the `api-docs` resource.
- `MCP_HOST` – bind address for the MCP server (default `127.0.0.1`).

## Tools

- `api.request` – make a single HTTP request.
- `api.assert` – assert status/headers/body/JSON pointer expectations.
- `api.collection.run` – execute a list of requests with optional assertions.
- `api.auth.set` / `api.auth.clear` – manage per-session auth headers.

## E2E tests (optional)

These tests hit a running app at `http://localhost:4001` and are excluded from the default `pnpm test`.

```bash
pnpm run test:e2e
```

They exercise:

- `GET /v3/api-docs`
- `POST /users/signin` with `admin/admin`
- `POST /users/signup` with a generated user

## Usage patterns

- Store auth headers for a session:
    - `api.auth.set` → `{ "headers": { "authorization": "Bearer <token>" } }`
- Make a request:
    - `api.request` → `{ "method": "POST", "url": "/users/signin", "body": { "username": "admin", "password": "admin" } }`
- Assert a response:
    - `api.assert` → `{ "response": <api.request output>, "expectations": { "status": 200, "jsonPath": [{ "path": "/token", "exists": true }] } }`
- Run a collection:
    - `api.collection.run` → `{ "steps": [{ "name": "signin", "request": { ... }, "assert": { "status": 200 } }] }`

## Client configuration

All examples point to `http://127.0.0.1:3000/mcp`.

### Cursor

`mcp.json` location:

- Project: `.cursor/mcp.json`
- Global: `~/.cursor/mcp.json`

```json
{
    "mcpServers": {
        "api-testing": {
            "url": "http://127.0.0.1:3000/mcp"
        }
    }
}
```

### Claude Code

```bash
claude mcp add-json api-testing '{"type":"http","url":"http://127.0.0.1:3000/mcp"}' --scope project
```

### Codex

```bash
codex mcp add api-testing --url http://127.0.0.1:3000/mcp
```

Or edit `~/.codex/config.toml`:

```toml
[mcp_servers.api-testing]
url = "http://127.0.0.1:3000/mcp"
```
