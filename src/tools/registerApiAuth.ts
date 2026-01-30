import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SessionState } from '../../types/session.js';
import { setAuthHeaders, clearAuthHeaders } from './apiAuth.js';

export function registerApiAuthTools(
  server: McpServer,
  getSessionState: (sessionId: string | undefined) => SessionState
): void {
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
      const sessionState = getSessionState(extra.sessionId);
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
      const sessionState = getSessionState(extra.sessionId);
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
