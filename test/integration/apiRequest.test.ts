import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';
import { createMockServer, closeMockServer, type MockServerContext } from './helpers/mockServer.js';

describe('api.request Integration', () => {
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

  describe('successful requests', () => {
    it('makes GET request and returns response', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServer.url}/api/test`,
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { status: number; bodyJson: unknown };
      expect(content.status).toBe(200);
      expect(content.bodyJson).toEqual({ message: 'Hello from mock API' });
    });

    it('makes POST request with JSON body', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: `${mockServer.url}/api/echo`,
        body: { test: 'data' },
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { bodyJson: { received: unknown } };
      expect(content.bodyJson.received).toEqual({ test: 'data' });
    });

    it('sends custom headers', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServer.url}/api/headers`,
        headers: { 'X-Custom-Header': 'test-value' },
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { bodyJson: { headers: Record<string, string> } };
      expect(content.bodyJson.headers['x-custom-header']).toBe('test-value');
    });

    it('appends query parameters', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServer.url}/api/query`,
        query: { foo: 'bar', baz: 'qux' },
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { bodyJson: { query: Record<string, string> } };
      expect(content.bodyJson.query).toEqual({ foo: 'bar', baz: 'qux' });
    });

    it('uses relative URL with base URL', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: '/api/test',
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { status: number };
      expect(content.status).toBe(200);
    });

    it('includes timing information', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServer.url}/api/test`,
      });

      expect(result.isError).toBeFalsy();
      const content = result.structuredContent as { timingMs: number };
      expect(content.timingMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('error handling', () => {
    it('rejects non-allowlisted host', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: 'https://evil.example.com/api',
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain('HOST_NOT_ALLOWED');
    });

    it('rejects relative URL when base URL not configured', async () => {
      const noBaseUrlClient = createMcpTestClient({
        allowedHosts: ['example.com'],
        baseUrl: undefined,
      });

      try {
        const sessionId = await noBaseUrlClient.initializeSession();

        const result = await noBaseUrlClient.callTool(sessionId, 'api.request', {
          method: 'GET',
          url: '/api/test',
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('MISSING_BASE_URL');
      } finally {
        await noBaseUrlClient.cleanup();
      }
    });

    it('times out slow requests', async () => {
      const fastTimeoutClient = createMcpTestClient({
        allowedHosts: [`127.0.0.1:${mockServer.port}`],
        baseUrl: mockServer.url,
        timeoutMs: 100,
      });

      try {
        const sessionId = await fastTimeoutClient.initializeSession();

        const result = await fastTimeoutClient.callTool(sessionId, 'api.request', {
          method: 'GET',
          url: `${mockServer.url}/api/slow`,
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('TIMEOUT');
      } finally {
        await fastTimeoutClient.cleanup();
      }
    });
  });
});
