import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createInitializeRequest,
  createJsonRpcRequest,
  createMcpTestClient,
  expectJsonRpcError,
  type McpTestClient,
} from '../helpers/mcpTestClient.js';

describe('HTTP Handlers Integration', () => {
  let client: McpTestClient;

  beforeAll(() => {
    client = createMcpTestClient();
  });

  afterAll(() => client.cleanup());
  afterEach(() => client.cleanupTransports());

  describe('POST /mcp', () => {
    it('returns 406 when Accept header is missing required types', async () => {
      const response = await fetch(`${client.baseUrl}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createInitializeRequest()),
      });

      await expectJsonRpcError(response, 406, 'Not Acceptable');
    });

    it('creates a new session on initialize request', async () => {
      const response = await client.post(createInitializeRequest());

      expect(response.status).toBe(200);
      expect(response.headers.get('mcp-session-id')).toBeTruthy();
      expect(response.headers.get('content-type')).toContain('text/event-stream');

      const text = await response.text();
      expect(text).toContain('event: message');
      expect(text).toContain('"protocolVersion"');
    });

    it('returns 400 when no session ID and not an initialize request', async () => {
      const response = await client.post(createJsonRpcRequest('tools/list'));
      await expectJsonRpcError(response, 400, 'No valid session ID');
    });

    it('reuses existing transport for subsequent requests with session ID', async () => {
      const sessionId = await client.initializeSession();
      const response = await client.post(createJsonRpcRequest('tools/list', {}, 2), sessionId);
      expect(response.status).toBe(200);
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await client.post(createJsonRpcRequest('tools/list'), 'invalid-session-id');
      await expectJsonRpcError(response, 400, 'No valid session ID');
    });
  });

  describe('GET /mcp', () => {
    it('returns 400 when session ID is missing', async () => {
      const response = await client.get();
      await expectJsonRpcError(response, 400, 'Invalid or missing session ID');
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await client.get('invalid-session-id');
      await expectJsonRpcError(response, 400, 'Invalid or missing session ID');
    });

    it('accepts valid session ID', async () => {
      const sessionId = await client.initializeSession();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 100);

      try {
        await fetch(`${client.baseUrl}/mcp`, {
          method: 'GET',
          headers: { 'mcp-session-id': sessionId, Accept: 'text/event-stream' },
          signal: controller.signal,
        });
      } catch (error) {
        if ((error as Error).name !== 'AbortError') throw error;
      } finally {
        clearTimeout(timeoutId);
      }
    });
  });

  describe('DELETE /mcp', () => {
    it('returns 400 when session ID is missing', async () => {
      const response = await client.delete();
      await expectJsonRpcError(response, 400, 'Invalid or missing session ID');
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await client.delete('invalid-session-id');
      await expectJsonRpcError(response, 400, 'Invalid or missing session ID');
    });

    it('terminates session successfully', async () => {
      const sessionId = await client.initializeSession();
      const response = await client.delete(sessionId);
      expect(response.status).toBe(200);
    });

    it('session is no longer usable after deletion', async () => {
      const sessionId = await client.initializeSession();
      await client.delete(sessionId);

      const response = await client.post(createJsonRpcRequest('tools/list'), sessionId);
      expect(response.status).toBe(400);
    });
  });

  describe('Session lifecycle', () => {
    it('creates session state when transport initializes', async () => {
      const sessionId = await client.initializeSession();
      const session = client.context.sessionStore.get(sessionId);

      expect(session).toBeDefined();
      expect(session?.authHeaders).toEqual({});
    });

    it('removes session state when transport closes', async () => {
      const sessionId = await client.initializeSession();
      expect(client.context.sessionStore.get(sessionId)).toBeDefined();

      await client.delete(sessionId);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(client.context.sessionStore.get(sessionId)).toBeUndefined();
    });

    it('supports multiple concurrent sessions', async () => {
      const sessionId1 = await client.initializeSession();
      const sessionId2 = await client.initializeSession();

      expect(sessionId1).not.toBe(sessionId2);
      expect(client.context.sessionStore.get(sessionId1)).toBeDefined();
      expect(client.context.sessionStore.get(sessionId2)).toBeDefined();

      await client.delete(sessionId1);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(client.context.sessionStore.get(sessionId1)).toBeUndefined();
      expect(client.context.sessionStore.get(sessionId2)).toBeDefined();
    });
  });
});
