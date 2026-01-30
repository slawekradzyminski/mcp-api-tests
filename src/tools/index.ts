import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { ApiRequestInput } from '../../types/api.js';
import { executeApiRequest, ApiRequestError } from './apiRequest.js';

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
}
