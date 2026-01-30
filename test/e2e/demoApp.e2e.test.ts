import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';

const DEMO_APP_URL = process.env.MCP_API_TEST_BASE_URL || 'http://localhost:4001';
const DEMO_APP_HOST = new URL(DEMO_APP_URL).host;

function createTestUser() {
  const timestamp = Date.now();
  return {
    username: `testuser${timestamp}`,
    email: `test${timestamp}@example.com`,
    password: 'password123',
    firstName: 'Test',
    lastName: 'User',
    roles: ['ROLE_CLIENT'],
  };
}

describe('Demo App E2E Tests', () => {
  let client: McpTestClient;

  beforeAll(async () => {
    client = createMcpTestClient({
      allowedHosts: [DEMO_APP_HOST],
      baseUrl: DEMO_APP_URL,
      timeoutMs: 10_000,
    });
  });

  afterAll(async () => {
    await client.cleanup();
  });

  afterEach(() => client.cleanupTransports());

  describe('api-docs resource', () => {
    it('lists the api-docs resource', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.listResources(sessionId);

      expect(result.resources).toContainEqual(
        expect.objectContaining({
          uri: 'docs://api-docs',
          name: 'api-docs',
        })
      );
    });
  });

  describe('exploratory-api-plan prompt', () => {
    it('returns prompt with demo app base URL', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.getPrompt(sessionId, 'exploratory-api-plan');

      expect(result.messages[0].content.text).toContain(`Base URL: ${DEMO_APP_URL}`);
    });
  });

  describe('sign up flow', () => {
    it('registers a new user with api.request', async () => {
      const sessionId = await client.initializeSession();
      const testUser = createTestUser();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signup',
        body: testUser,
      });

      const response = result.structuredContent as { status: number };
      expect([200, 201]).toContain(response.status);
    });

    it('rejects duplicate registration', async () => {
      const sessionId = await client.initializeSession();
      const testUser = createTestUser();

      await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signup',
        body: testUser,
      });

      const duplicateResult = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signup',
        body: testUser,
      });

      const response = duplicateResult.structuredContent as { status: number };
      expect([400, 409, 422]).toContain(response.status);
    });
  });

  describe('sign in flow', () => {
    const testUser = createTestUser();

    beforeAll(async () => {
      const sessionId = await client.initializeSession();
      await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signup',
        body: testUser,
      });
      await client.cleanupTransports();
    });

    it('authenticates with valid credentials', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signin',
        body: { username: testUser.username, password: testUser.password },
      });

      const response = result.structuredContent as { status: number; bodyJson: { token?: string } };
      expect(response.status).toBe(200);
      expect(response.bodyJson.token).toBeDefined();
    });

    it('rejects invalid credentials', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signin',
        body: { username: testUser.username, password: 'wrongPassword123' },
      });

      const response = result.structuredContent as { status: number };
      expect([401, 422]).toContain(response.status);
    });
  });

  describe('auth flow with api.auth.set', () => {
    it('sets auth token and accesses protected endpoint', async () => {
      const sessionId = await client.initializeSession();
      const testUser = createTestUser();

      await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signup',
        body: testUser,
      });

      const signinResult = await client.callTool(sessionId, 'api.request', {
        method: 'POST',
        url: '/users/signin',
        body: { username: testUser.username, password: testUser.password },
      });

      const signinResponse = signinResult.structuredContent as { bodyJson: { token?: string } };
      const token = signinResponse.bodyJson.token;
      expect(token).toBeDefined();

      await client.callTool(sessionId, 'api.auth.set', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const userResult = await client.callTool(sessionId, 'api.request', {
        method: 'GET',
        url: `/users/${testUser.username}`,
      });

      const userResponse = userResult.structuredContent as { status: number; bodyJson: { username?: string } };
      expect(userResponse.status).toBe(200);
      expect(userResponse.bodyJson.username).toBe(testUser.username);
    });
  });

  describe('collection flow', () => {
    it('runs sign up and sign in as a collection', async () => {
      const sessionId = await client.initializeSession();
      const testUser = createTestUser();

      const result = await client.callTool(sessionId, 'api.collection.run', {
        steps: [
          {
            name: 'Sign up',
            request: {
              method: 'POST',
              url: '/users/signup',
              body: testUser,
            },
            assert: { status: [200, 201] },
          },
          {
            name: 'Sign in',
            request: {
              method: 'POST',
              url: '/users/signin',
              body: { username: testUser.username, password: testUser.password },
            },
            assert: {
              status: 200,
              jsonPath: [{ pointer: '/token', exists: true }],
            },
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
  });
});
