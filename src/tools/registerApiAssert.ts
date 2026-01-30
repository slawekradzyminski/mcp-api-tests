import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { assertResponse } from './apiAssert.js';
import { AssertionExpectationsSchema } from './schemas.js';

export function registerApiAssertTool(server: McpServer): void {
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
