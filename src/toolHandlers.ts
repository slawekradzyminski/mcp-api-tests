import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ApiAssertExpectations, ApiRequestInput, ApiResponse } from './apiTestingTools.js';
import { assertResponse, runCollection } from './apiTestingTools.js';
import type { RuntimeConfig } from './config.js';
import { buildApiTestingConfig } from './config.js';
import type { SessionStore } from './sessionStore.js';
import {
  apiAssertSchema,
  apiAuthClearSchema,
  apiAuthSetSchema,
  apiCollectionSchema,
  apiRequestSchema,
  apiResponseSchema
} from './schemas.js';
import { apiRequestSummary, performApiRequestWithConfig } from './toolRuntime.js';

type ToolContext = {
  runtimeConfig: RuntimeConfig;
  sessions: SessionStore;
};

export const registerApiTestingTools = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    'api.request',
    {
      title: 'API Request',
      description: 'Perform a single HTTP request against an allowlisted API.',
      inputSchema: apiRequestSchema,
      outputSchema: apiResponseSchema
    },
    async (input, extra): Promise<CallToolResult> => {
      const config = buildApiTestingConfig(context.runtimeConfig);
      const sessionState = context.sessions.get(extra.sessionId ?? '');
      const authState = sessionState ? { headers: sessionState.authHeaders } : undefined;
      const response = await performApiRequestWithConfig(input as ApiRequestInput, config, authState);
      return {
        content: [{ type: 'text', text: apiRequestSummary(response) }],
        structuredContent: response
      };
    }
  );

  server.registerTool(
    'api.assert',
    {
      title: 'API Assertion',
      description: 'Assert expectations against an API response.',
      inputSchema: apiAssertSchema
    },
    async ({ response, expectations }): Promise<CallToolResult> => {
      const result = assertResponse(response as ApiResponse, expectations as ApiAssertExpectations);
      return {
        content: [
          {
            type: 'text',
            text: result.pass ? 'Assertions passed.' : `Assertions failed:\n- ${result.failures.join('\n- ')}`
          }
        ],
        structuredContent: result
      };
    }
  );

  server.registerTool(
    'api.collection.run',
    {
      title: 'Run API Collection',
      description: 'Execute a list of API requests and optional assertions.',
      inputSchema: apiCollectionSchema
    },
    async ({ steps, continueOnError }, extra): Promise<CallToolResult> => {
      const config = buildApiTestingConfig(context.runtimeConfig);
      const sessionState = context.sessions.get(extra.sessionId ?? '');
      const authState = sessionState ? { headers: sessionState.authHeaders } : undefined;
      const result = await runCollection(steps, config, authState, continueOnError ?? false);
      return {
        content: [
          {
            type: 'text',
            text: result.pass ? 'Collection completed successfully.' : 'Collection completed with failures.'
          }
        ],
        structuredContent: result
      };
    }
  );

  server.registerTool(
    'api.auth.set',
    {
      title: 'Set Auth Headers',
      description: 'Store headers to apply to subsequent requests in this MCP session.',
      inputSchema: apiAuthSetSchema
    },
    async ({ headers }, extra): Promise<CallToolResult> => {
      const sessionId = extra.sessionId ?? '';
      const sessionState = context.sessions.ensure(sessionId);
      for (const [key, value] of Object.entries(headers)) {
        sessionState.authHeaders[key.toLowerCase()] = value;
      }
      return {
        content: [{ type: 'text', text: `Stored ${Object.keys(headers).length} auth headers.` }],
        structuredContent: { headers: sessionState.authHeaders }
      };
    }
  );

  server.registerTool(
    'api.auth.clear',
    {
      title: 'Clear Auth Headers',
      description: 'Clear stored auth headers for this MCP session.',
      inputSchema: apiAuthClearSchema
    },
    async ({ names }, extra): Promise<CallToolResult> => {
      const sessionId = extra.sessionId ?? '';
      const sessionState = context.sessions.ensure(sessionId);
      if (names && names.length > 0) {
        for (const name of names) {
          delete sessionState.authHeaders[name.toLowerCase()];
        }
      } else {
        sessionState.authHeaders = {};
      }
      return {
        content: [{ type: 'text', text: 'Auth headers cleared.' }],
        structuredContent: { headers: sessionState.authHeaders }
      };
    }
  );
};
