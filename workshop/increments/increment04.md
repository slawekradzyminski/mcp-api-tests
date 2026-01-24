# Increment 04: Assertions for API Responses

Branch: `increment04-assertions`

## Goal
Add `api.assert` for validating status, headers, body substrings, and JSON pointers.

## Theory
- Assertions turn raw responses into testable outcomes.
- JSON Pointer is a standard, lightweight way to access nested JSON values.

## Scope (new functionality)
- Assertion engine with structured failure output.
- JSON pointer resolver.
- `api.assert` tool schema and registration.

## Files touched
- `src/apiTestingTools.ts`
- `src/schemas.ts`
- `src/toolHandlers.ts`

## Acceptance criteria
- Supports status (single or list), header contains, body contains.
- JSON pointer expectations can check existence, equality, and substring for strings.
- Tool returns pass/fail plus list of failures.

## Notes for learners
- Ensure errors are descriptive, not just boolean.
- Treat JSON parse failures as assertion failures.

## Suggested verification
- Unit tests for `assertResponse` with JSON pointers.
