import { describe, expect, it } from 'vitest';

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { registerApiTestingTools } from '../src/toolHandlers.js';
import type { RuntimeConfig } from '../src/config.js';
import { createSessionStore } from '../src/sessionStore.js';

type ToolDefinition = {
  name: string;
  handler: (args: Record<string, unknown>, extra: { sessionId?: string }) => Promise<CallToolResult>;
};

const createServerStub = () => {
  const tools: ToolDefinition[] = [];
  return {
    tools,
    registerTool(
      name: string,
      _meta: Record<string, unknown>,
      handler: (args: Record<string, unknown>, extra: { sessionId?: string }) => Promise<CallToolResult>
    ) {
      tools.push({ name, handler });
    }
  };
};

const baseConfig: RuntimeConfig = {
  mcpPort: 3000,
  mcpHost: '127.0.0.1',
  apiTestBaseUrl: 'http://localhost:4001',
  apiTestAllowedHosts: new Set(['localhost:4001']),
  apiTestTimeoutMs: 1000,
  apiTestMaxBodyBytes: 1024,
  apiTestAllowedMethods: new Set(['GET'])
};

describe('toolHandlers', () => {
  it('registers tools and updates auth headers', async () => {
    const server = createServerStub();
    const sessions = createSessionStore();
    const context = {
      runtimeConfig: baseConfig,
      sessions
    };

    registerApiTestingTools(server as never, context);
    expect(server.tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining([
        'api.request',
        'api.assert',
        'api.collection.run',
        'api.auth.set',
        'api.auth.clear'
      ])
    );

    const authSet = server.tools.find((tool) => tool.name === 'api.auth.set');
    expect(authSet).toBeTruthy();

    await authSet!.handler({ headers: { Authorization: 'Token' } }, { sessionId: 'abc' });
    const session = sessions.get('abc');
    expect(session?.authHeaders.authorization).toBe('Token');
  });
});
