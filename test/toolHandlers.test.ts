import { describe, expect, it, vi } from 'vitest';

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { registerApiDocsResource, registerApiTestingTools } from '../src/toolHandlers.js';
import type { RuntimeConfig } from '../src/config.js';
import { createSessionStore } from '../src/sessionStore.js';

type ToolDefinition = {
  name: string;
  handler: (args: Record<string, unknown>, extra: { sessionId?: string }) => Promise<CallToolResult>;
};

const createServerStub = () => {
  const tools: ToolDefinition[] = [];
  const resources: Array<{ name: string; handler: (uri: URL) => Promise<unknown> }> = [];
  return {
    tools,
    resources,
    registerTool(
      name: string,
      _meta: Record<string, unknown>,
      handler: (args: Record<string, unknown>, extra: { sessionId?: string }) => Promise<CallToolResult>
    ) {
      tools.push({ name, handler });
    },
    registerResource(
      name: string,
      _uri: string,
      _meta: Record<string, unknown>,
      handler: (uri: URL) => Promise<unknown>
    ) {
      resources.push({ name, handler });
    },
    registerPrompt() {}
  };
};

const baseConfig: RuntimeConfig = {
  mcpPort: 3000,
  mcpHost: '127.0.0.1',
  apiTestBaseUrl: 'http://localhost:4001',
  apiTestAllowedHosts: new Set(['localhost:4001']),
  apiTestTimeoutMs: 1000,
  apiTestMaxBodyBytes: 1024,
  apiTestAllowedMethods: new Set(['GET']),
  apiDocsPath: undefined
};

describe('toolHandlers', () => {
  it('registers tools and updates auth headers', async () => {
    const server = createServerStub();
    const sessions = createSessionStore();
    const context = {
      runtimeConfig: baseConfig,
      sessions,
      readApiDocs: vi.fn().mockResolvedValue(null)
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

  it('registers api-docs resource and uses reader', async () => {
    const server = createServerStub();
    const sessions = createSessionStore();
    const readApiDocs = vi.fn().mockResolvedValue('{"openapi": "3.0.0"}');
    const context = {
      runtimeConfig: baseConfig,
      sessions,
      readApiDocs
    };

    registerApiDocsResource(server as never, context);
    expect(server.resources[0]?.name).toBe('api-docs');

    const result = await server.resources[0]!.handler(new URL('api-docs://local'));
    expect(readApiDocs).toHaveBeenCalled();
    expect(result).toMatchObject({
      contents: [{ text: '{"openapi": "3.0.0"}' }]
    });
  });
});
