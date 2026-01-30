import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';
import { createMockServer, closeMockServer, type MockServerContext } from './helpers/mockServer.js';

describe('api.assert Integration', () => {
  let client: McpTestClient;
  let mockServer: MockServerContext;

  beforeAll(async () => {
    mockServer = createMockServer();
    client = createMcpTestClient({
      allowedHosts: [`127.0.0.1:${mockServer.port}`],
      baseUrl: mockServer.url,
      timeoutMs: 5000,
      maxBodyBytes: 1024 * 1024,
    });
  });

  afterAll(async () => {
    await client.cleanup();
    await closeMockServer(mockServer);
  });

  afterEach(() => client.cleanupTransports());

  it('passes when all assertions match', async () => {
    const sessionId = await client.initializeSession();

    const requestResult = await client.callTool(sessionId, 'api.request', {
      method: 'GET',
      url: `${mockServer.url}/api/test`,
    });

    const response = requestResult.structuredContent as {
      status: number;
      headers: Record<string, string>;
      bodyText: string;
      bodyJson: unknown;
    };

    const assertResult = await client.callTool(sessionId, 'api.assert', {
      response: {
        status: response.status,
        headers: response.headers,
        bodyText: response.bodyText,
        bodyJson: response.bodyJson,
      },
      expectations: {
        status: 200,
        headerContains: { 'content-type': 'json' },
        jsonPath: [{ pointer: '/message', equals: 'Hello from mock API' }],
      },
    });

    expect(assertResult.isError).toBeFalsy();
    const content = assertResult.structuredContent as { pass: boolean; failures: string[] };
    expect(content.pass).toBe(true);
    expect(content.failures).toHaveLength(0);
  });

  it('fails when assertions do not match', async () => {
    const sessionId = await client.initializeSession();

    const requestResult = await client.callTool(sessionId, 'api.request', {
      method: 'GET',
      url: `${mockServer.url}/api/test`,
    });

    const response = requestResult.structuredContent as {
      status: number;
      headers: Record<string, string>;
      bodyText: string;
      bodyJson: unknown;
    };

    const assertResult = await client.callTool(sessionId, 'api.assert', {
      response: {
        status: response.status,
        headers: response.headers,
        bodyText: response.bodyText,
        bodyJson: response.bodyJson,
      },
      expectations: {
        status: 404,
        jsonPath: [{ pointer: '/missing', exists: true }],
      },
    });

    expect(assertResult.isError).toBeFalsy();
    const content = assertResult.structuredContent as { pass: boolean; failures: string[] };
    expect(content.pass).toBe(false);
    expect(content.failures.length).toBeGreaterThan(0);
  });
});
