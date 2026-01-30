import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { SessionState } from '../../types/session.js';
import { runCollection } from './apiCollection.js';
import { ApiRequestInputSchema, AssertionExpectationsSchema } from './schemas.js';

export function registerApiCollectionTool(
  server: McpServer,
  config: ServerConfig,
  getSessionState: (sessionId: string | undefined) => SessionState
): void {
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
      const sessionState = getSessionState(extra.sessionId);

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
}
