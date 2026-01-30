import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { ApiRequestInput } from '../../types/api.js';
import { executeApiRequest, ApiRequestError } from './apiRequest.js';
import { assertResponse } from './apiAssert.js';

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

export function registerTools(server: McpServer, config: ServerConfig): void {
  server.registerTool(
    'api.request',
    {
      title: 'API Request',
      description:
        'Make an HTTP request to an API endpoint. ' +
        'Only hosts in the allowlist can be called. ' +
        'Use relative URLs with MCP_API_TEST_BASE_URL for environment-agnostic tests.',
      inputSchema: ApiRequestInputSchema,
    },
    async (input) => {
      try {
        const requestInput: ApiRequestInput = {
          method: input.method,
          url: input.url,
          headers: input.headers,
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
}
