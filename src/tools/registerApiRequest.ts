import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { SessionState } from '../../types/session.js';
import type { ApiRequestInput } from '../../types/api.js';
import { executeApiRequest, ApiRequestError } from './apiRequest.js';
import { ApiRequestInputSchema } from './schemas.js';

export function registerApiRequestTool(
  server: McpServer,
  config: ServerConfig,
  getSessionState: (sessionId: string | undefined) => SessionState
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
        const sessionState = getSessionState(extra.sessionId);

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
}
