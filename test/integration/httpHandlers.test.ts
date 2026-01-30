import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type AppContext } from '../../src/app.js';

interface JsonRpcError {
  jsonrpc: string;
  error: {
    code: number;
    message: string;
  };
  id: number | null;
}

describe('HTTP Handlers Integration', () => {
  let context: AppContext;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    context = createApp();
    server = context.app.listen(0);
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    for (const [, transport] of context.transports.entries()) {
      await transport.close();
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterEach(async () => {
    for (const [, transport] of context.transports.entries()) {
      await transport.close();
    }
    context.transports.clear();
  });

  function createInitializeRequest() {
    return {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      },
    };
  }

  async function initializeSession(): Promise<string> {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify(createInitializeRequest()),
    });
    const sessionId = response.headers.get('mcp-session-id');
    if (!sessionId) throw new Error('No session ID in response');
    return sessionId;
  }

  describe('POST /mcp', () => {
    it('returns 406 when Accept header is missing required types', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(createInitializeRequest()),
      });

      expect(response.status).toBe(406);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('Not Acceptable');
    });

    it('creates a new session on initialize request', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify(createInitializeRequest()),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('mcp-session-id')).toBeTruthy();
      expect(response.headers.get('content-type')).toContain('text/event-stream');

      const text = await response.text();
      expect(text).toContain('event: message');
      expect(text).toContain('"protocolVersion"');
    });

    it('returns 400 when no session ID and not an initialize request', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('No valid session ID');
    });

    it('reuses existing transport for subsequent requests with session ID', async () => {
      const sessionId = await initializeSession();

      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'mcp-session-id': sessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        }),
      });

      expect(response.status).toBe(200);
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'mcp-session-id': 'invalid-session-id',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('No valid session ID');
    });
  });

  describe('GET /mcp', () => {
    it('returns 400 when session ID is missing', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'GET',
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('Invalid or missing session ID');
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'GET',
        headers: {
          'mcp-session-id': 'invalid-session-id',
        },
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('Invalid or missing session ID');
    });

    it('accepts valid session ID', async () => {
      const sessionId = await initializeSession();

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 100);

      try {
        await fetch(`${baseUrl}/mcp`, {
          method: 'GET',
          headers: {
            'mcp-session-id': sessionId,
            Accept: 'text/event-stream',
          },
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
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('Invalid or missing session ID');
    });

    it('returns 400 for invalid session ID', async () => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: {
          'mcp-session-id': 'invalid-session-id',
        },
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as JsonRpcError;
      expect(body.error.message).toContain('Invalid or missing session ID');
    });

    it('terminates session successfully', async () => {
      const sessionId = await initializeSession();

      const deleteResponse = await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: {
          'mcp-session-id': sessionId,
        },
      });

      expect(deleteResponse.status).toBe(200);
    });

    it('session is no longer usable after deletion', async () => {
      const sessionId = await initializeSession();

      await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: {
          'mcp-session-id': sessionId,
        },
      });

      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'mcp-session-id': sessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });

      expect(response.status).toBe(400);
    });
  });

  describe('Session lifecycle', () => {
    it('creates session state when transport initializes', async () => {
      const sessionId = await initializeSession();

      const session = context.sessionStore.get(sessionId);
      expect(session).toBeDefined();
      expect(session?.authHeaders).toEqual({});
    });

    it('removes session state when transport closes', async () => {
      const sessionId = await initializeSession();

      expect(context.sessionStore.get(sessionId)).toBeDefined();

      await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: {
          'mcp-session-id': sessionId,
        },
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(context.sessionStore.get(sessionId)).toBeUndefined();
    });

    it('supports multiple concurrent sessions', async () => {
      const sessionId1 = await initializeSession();
      const sessionId2 = await initializeSession();

      expect(sessionId1).not.toBe(sessionId2);
      expect(context.sessionStore.get(sessionId1)).toBeDefined();
      expect(context.sessionStore.get(sessionId2)).toBeDefined();

      await fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: { 'mcp-session-id': sessionId1 },
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(context.sessionStore.get(sessionId1)).toBeUndefined();
      expect(context.sessionStore.get(sessionId2)).toBeDefined();
    });
  });
});
