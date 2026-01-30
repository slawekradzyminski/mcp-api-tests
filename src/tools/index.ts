import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { SessionStore } from '../../types/session.js';
import type { ApiRequestInput } from '../../types/api.js';
import { executeApiRequest, ApiRequestError } from './apiRequest.js';
import { assertResponse } from './apiAssert.js';
import { runCollection } from './apiCollection.js';
import { setAuthHeaders, clearAuthHeaders } from './apiAuth.js';

const methodSchema = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

const ApiRequestInputSchema = {
  method: methodSchema.describe('HTTP method'),
  url: z.string().describe('URL (absolute or relative to base URL)'),
  headers: z
    .record(z.string(), z.string())
    .optional()
    .describe('Request headers'),
  query: z
    .record(z.string(), z.string())
    .optional()
    .describe('Query parameters'),
  body: z.unknown().optional().describe('Request body (JSON or string)'),
  timeoutMs: z.number().positive().optional().describe('Request timeout in milliseconds'),
  followRedirects: z.boolean().optional().describe('Whether to follow redirects (default: true)'),
};

function getSessionState(sessionStore: SessionStore, sessionId: string | undefined) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }
  const state = sessionStore.get(sessionId);
  if (!state) {
    throw new Error(`Session not found: ${sessionId}`);
  }
  return state;
}

export function registerTools(
  server: McpServer,
  config: ServerConfig,
  sessionStore: SessionStore
): void {
  server.registerTool(
    'api.request',
    {
      title: 'API Request',
      description:
        'Make an HTTP request to an API endpoint. ' +
        'Only hosts in the allowlist can be called. ' +
        'Use relative URLs with MCP_API_TEST_BASE_URL for environment-agnostic tests. ' +
        'Session auth headers are automatically included.',
      inputSchema: ApiRequestInputSchema,
    },
    async (input, extra) => {
      try {
        const sessionState = getSessionState(sessionStore, extra.sessionId);

        const mergedHeaders: Record<string, string> = {};
        for (const [key, value] of Object.entries(sessionState.authHeaders)) {
          mergedHeaders[key.toLowerCase()] = value;
        }
        if (input.headers) {
          for (const [key, value] of Object.entries(input.headers)) {
            mergedHeaders[key.toLowerCase()] = value;
          }
        }

        const requestInput: ApiRequestInput = {
          method: input.method,
          url: input.url,
          headers: mergedHeaders,
          query: input.query,
          body: input.body,
          timeoutMs: input.timeoutMs,
          followRedirects: input.followRedirects,
        };

        const response = await executeApiRequest(requestInput, config);

        const summary = {
          status: response.status,
          ok: response.ok,
          headers: response.headers,
          bodyText: response.bodyText,
          bodyJson: response.bodyJson,
          bodyBytes: response.bodyBytes,
          timingMs: response.timingMs,
          url: response.url,
          method: response.method,
        };

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(summary, null, 2),
            },
          ],
          structuredContent: summary,
        };
      } catch (error) {
        if (error instanceof ApiRequestError) {
          return {
            content: [
              {
                type: 'text' as const,
                text: `Error [${error.code}]: ${error.message}`,
              },
            ],
            isError: true,
          };
        }
        throw error;
      }
    }
  );

  const JsonPathExpectationSchema = z.object({
    pointer: z.string().describe('JSON pointer (RFC 6901), e.g. /data/items/0/name'),
    exists: z.boolean().optional().describe('Assert that the path exists (or does not exist)'),
    equals: z.unknown().optional().describe('Assert deep equality with this value'),
    contains: z.string().optional().describe('Assert string value contains this substring'),
  });

  const AssertionExpectationsSchema = {
    status: z
      .union([z.number(), z.array(z.number())])
      .optional()
      .describe('Expected status code(s)'),
    headerContains: z
      .record(z.string(), z.string())
      .optional()
      .describe('Headers that should contain the specified substrings'),
    bodyContains: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .describe('Substrings that should be present in the body'),
    jsonPath: z
      .array(JsonPathExpectationSchema)
      .optional()
      .describe('JSON pointer expectations'),
  };

  const ApiAssertInputSchema = {
    response: z
      .object({
        status: z.number().describe('HTTP status code'),
        headers: z.record(z.string(), z.string()).describe('Response headers'),
        bodyText: z.string().describe('Response body as text'),
        bodyJson: z.unknown().optional().describe('Parsed JSON body (if available)'),
      })
      .describe('Response from api.request'),
    expectations: z.object(AssertionExpectationsSchema).describe('Assertion expectations'),
  };

  server.registerTool(
    'api.assert',
    {
      title: 'API Assert',
      description:
        'Assert expectations on an API response. ' +
        'Supports status codes, header/body contains, and JSON pointer checks.',
      inputSchema: ApiAssertInputSchema,
    },
    async (input) => {
      const result = assertResponse(
        {
          status: input.response.status,
          headers: input.response.headers,
          bodyText: input.response.bodyText,
          bodyJson: input.response.bodyJson,
        },
        {
          status: input.expectations.status,
          headerContains: input.expectations.headerContains,
          bodyContains: input.expectations.bodyContains,
          jsonPath: input.expectations.jsonPath,
        }
      );

      const structuredContent: Record<string, unknown> = {
        pass: result.pass,
        failures: result.failures,
      };

      return {
        content: [
          {
            type: 'text' as const,
            text: result.pass
              ? 'All assertions passed.'
              : `Assertions failed:\n${result.failures.map((f) => `  - ${f}`).join('\n')}`,
          },
        ],
        structuredContent,
      };
    }
  );

  const CollectionStepSchema = z.object({
    name: z.string().optional().describe('Optional name for this step'),
    request: z.object(ApiRequestInputSchema).describe('Request to make'),
    assert: z.object(AssertionExpectationsSchema).optional().describe('Optional assertions'),
  });

  const CollectionInputSchema = {
    steps: z.array(CollectionStepSchema).min(1).describe('Steps to execute in order'),
    continueOnError: z
      .boolean()
      .optional()
      .describe('If true, continue executing steps after a failure (default: false)'),
  };

  server.registerTool(
    'api.collection.run',
    {
      title: 'Run API Collection',
      description:
        'Execute a sequence of API requests with optional assertions. ' +
        'Session auth headers are automatically included in each request.',
      inputSchema: CollectionInputSchema,
    },
    async (input, extra) => {
      const sessionState = getSessionState(sessionStore, extra.sessionId);

      const result = await runCollection(
        input.steps.map((step) => ({
          name: step.name,
          request: {
            method: step.request.method,
            url: step.request.url,
            headers: step.request.headers,
            query: step.request.query,
            body: step.request.body,
            timeoutMs: step.request.timeoutMs,
            followRedirects: step.request.followRedirects,
          },
          assert: step.assert
            ? {
                status: step.assert.status,
                headerContains: step.assert.headerContains,
                bodyContains: step.assert.bodyContains,
                jsonPath: step.assert.jsonPath,
              }
            : undefined,
        })),
        config,
        sessionState,
        input.continueOnError ?? false
      );

      const structuredContent: Record<string, unknown> = {
        pass: result.pass,
        stepsExecuted: result.stepsExecuted,
        stepsPassed: result.stepsPassed,
        stepsFailed: result.stepsFailed,
        steps: result.steps,
      };

      const summary = result.pass
        ? `Collection passed: ${result.stepsPassed}/${result.stepsExecuted} steps succeeded.`
        : `Collection failed: ${result.stepsFailed}/${result.stepsExecuted} steps failed.`;

      return {
        content: [
          {
            type: 'text' as const,
            text: summary,
          },
        ],
        structuredContent,
      };
    }
  );

  const AuthSetInputSchema = {
    headers: z
      .record(z.string(), z.string())
      .describe('Headers to set for this session (e.g., {"Authorization": "Bearer token"})'),
  };

  server.registerTool(
    'api.auth.set',
    {
      title: 'Set Auth Headers',
      description:
        'Set authentication headers that will be automatically included in all subsequent ' +
        'api.request and api.collection.run calls within this session.',
      inputSchema: AuthSetInputSchema,
    },
    async (input, extra) => {
      const sessionState = getSessionState(sessionStore, extra.sessionId);
      const setHeaders = setAuthHeaders(sessionState, input.headers);

      const structuredContent: Record<string, unknown> = {
        headersSet: setHeaders,
        totalAuthHeaders: Object.keys(sessionState.authHeaders).length,
      };

      return {
        content: [
          {
            type: 'text' as const,
            text: `Auth headers set: ${setHeaders.join(', ')}`,
          },
        ],
        structuredContent,
      };
    }
  );

  const AuthClearInputSchema = {
    headers: z
      .array(z.string())
      .optional()
      .describe('Specific header names to clear (if omitted, clears all auth headers)'),
  };

  server.registerTool(
    'api.auth.clear',
    {
      title: 'Clear Auth Headers',
      description:
        'Clear authentication headers from this session. ' +
        'If no header names are specified, all auth headers are cleared.',
      inputSchema: AuthClearInputSchema,
    },
    async (input, extra) => {
      const sessionState = getSessionState(sessionStore, extra.sessionId);
      const clearedHeaders = clearAuthHeaders(sessionState, input.headers);

      const structuredContent: Record<string, unknown> = {
        headersCleared: clearedHeaders,
        remainingAuthHeaders: Object.keys(sessionState.authHeaders).length,
      };

      const message =
        clearedHeaders.length > 0
          ? `Auth headers cleared: ${clearedHeaders.join(', ')}`
          : 'No auth headers to clear.';

      return {
        content: [
          {
            type: 'text' as const,
            text: message,
          },
        ],
        structuredContent,
      };
    }
  );
}
