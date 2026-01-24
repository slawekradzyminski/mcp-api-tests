# MCP API Testing Server

Minimal MCP server for agentic API testing with an outbound allowlist.

## Quick Links

- Start server: `npm run server`
- Unit tests: `npm test`
- E2E tests (requires app): `npm run test:e2e`

## Quickstart

```bash
npm install
export MCP_API_TEST_ALLOWED_HOSTS="127.0.0.1,api.internal.example.com"
export MCP_API_TEST_BASE_URL="http://127.0.0.1:4001"
export MCP_API_TEST_DOCS_PATH="/absolute/path/to/api-docs.json"
npm run server
```

## Environment Variables

| Variable                       | Required | Description                                                              | Default                                  |
| ------------------------------ | -------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| `MCP_API_TEST_ALLOWED_HOSTS`   | Yes      | Comma-separated hostnames (optionally host:port) for outbound allowlist. | —                                        |
| `MCP_API_TEST_BASE_URL`        | No       | Base URL for relative paths.                                             | —                                        |
| `MCP_API_TEST_TIMEOUT_MS`      | No       | Request timeout in ms.                                                   | `20000`                                  |
| `MCP_API_TEST_MAX_BODY_BYTES`  | No       | Max response size in bytes.                                              | `1048576`                                |
| `MCP_API_TEST_ALLOWED_METHODS` | No       | Comma-separated methods.                                                 | `GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS` |
| `MCP_API_TEST_DOCS_PATH`       | No       | File path for `api-docs` resource.                                       | —                                        |
| `MCP_HOST`                     | No       | Bind address for MCP server.                                             | `127.0.0.1`                              |

## Tools

- `api.request` – make a single HTTP request.
- `api.assert` – assert status/headers/body/JSON pointer expectations.
- `api.collection.run` – execute a list of requests with optional assertions.
- `api.auth.set` / `api.auth.clear` – manage per-session auth headers.

## Example Usage

### Sign in

```json
{
  "tool": "api.request",
  "arguments": {
    "method": "POST",
    "url": "/users/signin",
    "body": {
      "username": "admin",
      "password": "admin"
    }
  }
}
```

### Sign up

```json
{
  "tool": "api.request",
  "arguments": {
    "method": "POST",
    "url": "/users/signup",
    "body": {
      "username": "new_user_123",
      "email": "new_user_123@example.com",
      "password": "password123",
      "firstName": "Agentic",
      "lastName": "Tester",
      "roles": ["ROLE_CLIENT"]
    }
  }
}
```

### Assert a response

```json
{
  "tool": "api.assert",
  "arguments": {
    "response": "<api.request output>",
    "expectations": {
      "status": 200,
      "jsonPath": [{ "path": "/token", "exists": true }]
    }
  }
}
```

## Usage Patterns

- Store auth headers for a session:
  - `api.auth.set` → `{ "headers": { "authorization": "Bearer <token>" } }`
- Make a request:
  - `api.request` → `{ "method": "POST", "url": "/users/signin", "body": { "username": "admin", "password": "admin" } }`
- Assert a response:
  - `api.assert` → `{ "response": <api.request output>, "expectations": { "status": 200, "jsonPath": [{ "path": "/token", "exists": true }] } }`
- Run a collection:
  - `api.collection.run` → `{ "steps": [{ "name": "signin", "request": { ... }, "assert": { "status": 200 } }] }`

## Client Configuration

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

## E2E Tests (Optional)

These tests hit a running app at `http://localhost:4001` and are excluded from the default `npm test`.

```bash
npm run test:e2e
```

They exercise:

- `GET /v3/api-docs`
- `POST /users/signin` with `admin/admin`
- `POST /users/signup` with a generated user

## FAQ

### Why is `api.request` rejecting my URL?

`MCP_API_TEST_ALLOWED_HOSTS` must include the host (and port if non-default). Example: `localhost:4001`.

### How do I keep auth between calls?

Use `api.auth.set` once per session; headers are stored and reused automatically.

### Can I disable the allowlist?

No. If the allowlist is empty, `api.request` rejects all URLs by design.

## Documentation

- Local SDK docs:
  - [docs/server.md](docs/server.md) – building MCP servers, transports, tools/resources/prompts, CORS, DNS rebinding, and deployment patterns.
  - [docs/client.md](docs/client.md) – using the high-level client, transports, backwards compatibility, and OAuth helpers.
  - [docs/capabilities.md](docs/capabilities.md) – sampling, elicitation (form and URL), and experimental task-based execution.
  - [docs/faq.md](docs/faq.md) – environment and troubleshooting FAQs (including Node.js Web Crypto support).
- External references:
  - [SDK API documentation](https://modelcontextprotocol.github.io/typescript-sdk/)
  - [Model Context Protocol documentation](https://modelcontextprotocol.io)
  - [MCP Specification](https://spec.modelcontextprotocol.io)
  - [Example Servers](https://github.com/modelcontextprotocol/servers)
