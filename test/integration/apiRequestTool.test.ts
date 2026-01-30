import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';

describe('API Tools Integration', () => {
  let client: McpTestClient;
  let mockServer: Server;
  let mockServerUrl: string;

  beforeAll(async () => {
    const mockApp = express();
    mockApp.use(express.json());

    mockApp.get('/api/test', (_req, res) => {
      res.json({ message: 'Hello from mock API' });
    });

    mockApp.post('/api/echo', (req, res) => {
      res.json({ received: req.body });
    });

    mockApp.get('/api/slow', async (_req, res) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      res.json({ message: 'slow response' });
    });

    mockApp.get('/api/headers', (req, res) => {
      res.json({ headers: req.headers });
    });

    mockApp.get('/api/query', (req, res) => {
      res.json({ query: req.query });
    });

    mockServer = mockApp.listen(0);
    const mockAddress = mockServer.address() as AddressInfo;
    mockServerUrl = `http://127.0.0.1:${mockAddress.port}`;

    client = createMcpTestClient({
      allowedHosts: [`127.0.0.1:${mockAddress.port}`],
      baseUrl: mockServerUrl,
      timeoutMs: 5000,
      maxBodyBytes: 1024 * 1024,
    });
  });

  afterAll(async () => {
    await client.cleanup();
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  });

  afterEach(() => client.cleanupTransports());

  describe('successful requests', () => {
    it('makes GET request and returns response', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServerUrl}/api/test`,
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
        url: `${mockServerUrl}/api/echo`,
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
        url: `${mockServerUrl}/api/headers`,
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
        url: `${mockServerUrl}/api/query`,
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
        url: `${mockServerUrl}/api/test`,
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
        allowedHosts: [`127.0.0.1:${(mockServer.address() as AddressInfo).port}`],
        baseUrl: mockServerUrl,
        timeoutMs: 100,
      });

      try {
        const sessionId = await fastTimeoutClient.initializeSession();

        const result = await fastTimeoutClient.callTool(sessionId, 'api.request', {
          method: 'GET',
          url: `${mockServerUrl}/api/slow`,
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('TIMEOUT');
      } finally {
        await fastTimeoutClient.cleanup();
      }
    });
  });

  describe('api.assert', () => {
    it('passes when all assertions match', async () => {
      const sessionId = await client.initializeSession();

      const requestResult = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServerUrl}/api/test`,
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
        url: `${mockServerUrl}/api/test`,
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

  describe('api.auth', () => {
    it('sets auth headers that persist across requests', async () => {
      const sessionId = await client.initializeSession();

      await client.callTool(sessionId, 'api.auth.set', {
        headers: { 'X-Custom-Auth': 'secret-token' },
      });

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `${mockServerUrl}/api/headers`,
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
        url: `${mockServerUrl}/api/headers`,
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
        url: `${mockServerUrl}/api/headers`,
      });

      const response = result.structuredContent as { bodyJson: { headers: Record<string, string> } };
      expect(response.bodyJson.headers['x-auth-1']).toBeUndefined();
      expect(response.bodyJson.headers['x-auth-2']).toBeUndefined();
    });
  });

  describe('api.collection.run', () => {
    it('executes multiple steps in sequence', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.collection.run', {
        steps: [
          { name: 'Step 1', request: { method: 'GET', url: `${mockServerUrl}/api/test` } },
          {
            name: 'Step 2',
            request: { method: 'GET', url: `${mockServerUrl}/api/test` },
            assert: { status: 200 },
          },
        ],
      });

      const content = result.structuredContent as {
        pass: boolean;
        stepsExecuted: number;
        stepsPassed: number;
      };
      expect(content.pass).toBe(true);
      expect(content.stepsExecuted).toBe(2);
      expect(content.stepsPassed).toBe(2);
    });

    it('stops on first failure when continueOnError is false', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.collection.run', {
        steps: [
          {
            name: 'Fail',
            request: { method: 'GET', url: `${mockServerUrl}/api/test` },
            assert: { status: 404 },
          },
          { name: 'Never runs', request: { method: 'GET', url: `${mockServerUrl}/api/test` } },
        ],
        continueOnError: false,
      });

      const content = result.structuredContent as {
        pass: boolean;
        stepsExecuted: number;
        stepsFailed: number;
      };
      expect(content.pass).toBe(false);
      expect(content.stepsExecuted).toBe(1);
      expect(content.stepsFailed).toBe(1);
    });

    it('continues on failure when continueOnError is true', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.collection.run', {
        steps: [
          {
            name: 'Fail',
            request: { method: 'GET', url: `${mockServerUrl}/api/test` },
            assert: { status: 404 },
          },
          { name: 'Pass', request: { method: 'GET', url: `${mockServerUrl}/api/test` } },
        ],
        continueOnError: true,
      });

      const content = result.structuredContent as {
        pass: boolean;
        stepsExecuted: number;
        stepsPassed: number;
        stepsFailed: number;
      };
      expect(content.pass).toBe(false);
      expect(content.stepsExecuted).toBe(2);
      expect(content.stepsPassed).toBe(1);
      expect(content.stepsFailed).toBe(1);
    });

    it('includes session auth headers in collection requests', async () => {
      const sessionId = await client.initializeSession();

      await client.callTool(sessionId, 'api.auth.set', {
        headers: { 'X-Collection-Auth': 'collection-token' },
      });

      const result = await client.callTool(sessionId, 'api.collection.run', {
        steps: [
          { name: 'Check auth', request: { method: 'GET', url: `${mockServerUrl}/api/headers` } },
        ],
      });

      const content = result.structuredContent as { steps: Array<{ response: { bodyJson: { headers: Record<string, string> } } }> };
      expect(content.steps[0].response.bodyJson.headers['x-collection-auth']).toBe('collection-token');
    });
  });
});
