import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';
import { createMockServer, closeMockServer, type MockServerContext } from './helpers/mockServer.js';

describe('api.auth Integration', () => {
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

  it('sets auth headers that persist across requests', async () => {
    const sessionId = await client.initializeSession();

    await client.callTool(sessionId, 'api.auth.set', {
      headers: { 'X-Custom-Auth': 'secret-token' },
    });

    const result = await client.callTool(sessionId, 'api.request', {
      method: 'GET',
      url: `${mockServer.url}/api/headers`,
    });

    const response = result.structuredContent as { bodyJson: { headers: Record<string, string> } };
    expect(response.bodyJson.headers['x-custom-auth']).toBe('secret-token');
  });

  it('clears specific auth headers', async () => {
    const sessionId = await client.initializeSession();

    await client.callTool(sessionId, 'api.auth.set', {
      headers: { 'X-Auth-1': 'value1', 'X-Auth-2': 'value2' },
    });

    await client.callTool(sessionId, 'api.auth.clear', {
      headers: ['X-Auth-1'],
    });

    const result = await client.callTool(sessionId, 'api.request', {
      method: 'GET',
      url: `${mockServer.url}/api/headers`,
    });

    const response = result.structuredContent as { bodyJson: { headers: Record<string, string> } };
    expect(response.bodyJson.headers['x-auth-1']).toBeUndefined();
    expect(response.bodyJson.headers['x-auth-2']).toBe('value2');
  });

  it('clears all auth headers when no names specified', async () => {
    const sessionId = await client.initializeSession();

    await client.callTool(sessionId, 'api.auth.set', {
      headers: { 'X-Auth-1': 'value1', 'X-Auth-2': 'value2' },
    });

    await client.callTool(sessionId, 'api.auth.clear', {});

    const result = await client.callTool(sessionId, 'api.request', {
      method: 'GET',
      url: `${mockServer.url}/api/headers`,
    });

    const response = result.structuredContent as { bodyJson: { headers: Record<string, string> } };
    expect(response.bodyJson.headers['x-auth-1']).toBeUndefined();
    expect(response.bodyJson.headers['x-auth-2']).toBeUndefined();
  });
});
