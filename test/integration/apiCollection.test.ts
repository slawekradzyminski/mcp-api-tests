import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';
import { createMockServer, closeMockServer, type MockServerContext } from './helpers/mockServer.js';

describe('api.collection.run Integration', () => {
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

  it('executes multiple steps in sequence', async () => {
    const sessionId = await client.initializeSession();

    const result = await client.callTool(sessionId, 'api.collection.run', {
      steps: [
        { name: 'Step 1', request: { method: 'GET', url: `${mockServer.url}/api/test` } },
        {
          name: 'Step 2',
          request: { method: 'GET', url: `${mockServer.url}/api/test` },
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
          request: { method: 'GET', url: `${mockServer.url}/api/test` },
          assert: { status: 404 },
        },
        { name: 'Never runs', request: { method: 'GET', url: `${mockServer.url}/api/test` } },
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
          request: { method: 'GET', url: `${mockServer.url}/api/test` },
          assert: { status: 404 },
        },
        { name: 'Pass', request: { method: 'GET', url: `${mockServer.url}/api/test` } },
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
        { name: 'Check auth', request: { method: 'GET', url: `${mockServer.url}/api/headers` } },
      ],
    });

    const content = result.structuredContent as {
      steps: Array<{ response: { bodyJson: { headers: Record<string, string> } } }>;
    };
    expect(content.steps[0].response.bodyJson.headers['x-collection-auth']).toBe('collection-token');
  });
});
