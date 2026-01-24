import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ApiAssertExpectations, ApiRequestInput, ApiResponse } from './apiTestingTools.js';
import { assertResponse } from './apiTestingTools.js';
import type { RuntimeConfig } from './config.js';
import { buildApiTestingConfig } from './config.js';
import { apiAssertSchema, apiRequestSchema, apiResponseSchema } from './schemas.js';
import { apiRequestSummary, performApiRequestWithConfig } from './toolRuntime.js';

type ToolContext = {
  runtimeConfig: RuntimeConfig;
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
    async (input): Promise<CallToolResult> => {
      const config = buildApiTestingConfig(context.runtimeConfig);
      const response = await performApiRequestWithConfig(input as ApiRequestInput, config);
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
};
