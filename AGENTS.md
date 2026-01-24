# Agentic Tips

- Start by reading `examples/server/README.md` for the server contract and environment setup.
- Always set `MCP_API_TEST_ALLOWED_HOSTS`; `api.request` rejects any URL not in the allowlist.
- Prefer relative URLs with `MCP_API_TEST_BASE_URL` to keep requests consistent.
- Use `api.auth.set` once per session and reuse the stored headers for follow‑up calls.
- For exploratory runs, request `api-docs` and draft a small collection before expanding.
- Keep payloads small and add assertions early to avoid long, noisy runs.

## Test Commands

- Unit tests: `pnpm test`
- Build: `pnpm typecheck:strict`
- E2E (requires app on `http://localhost:4001`): `pnpm test:e2e`
