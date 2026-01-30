import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import type { ServerConfig } from '../types/config.js';
import type { SessionStore } from '../types/session.js';
import { registerTools } from './tools/index.js';
import { registerResources } from './resources/index.js';
import { registerPrompts } from './prompts/index.js';

export interface TransportRegistry {
  get(sessionId: string): StreamableHTTPServerTransport | undefined;
  set(sessionId: string, transport: StreamableHTTPServerTransport): void;
  delete(sessionId: string): boolean;
  has(sessionId: string): boolean;
  entries(): IterableIterator<[string, StreamableHTTPServerTransport]>;
  clear(): void;
  [Symbol.iterator](): IterableIterator<[string, StreamableHTTPServerTransport]>;
}

function createTransportRegistry(): TransportRegistry {
  const transports = new Map<string, StreamableHTTPServerTransport>();
  return {
    get: (id) => transports.get(id),
    set: (id, t) => transports.set(id, t),
    delete: (id) => transports.delete(id),
    has: (id) => transports.has(id),
    entries: () => transports.entries(),
    clear: () => transports.clear(),
    [Symbol.iterator]: () => transports.entries(),
  };
}

const globalTransports = createTransportRegistry();

function createMcpServer(config: ServerConfig, sessionStore: SessionStore): McpServer {
  const server = new McpServer({
    name: 'mcp-api-testing-server',
    version: '1.0.0',
  });
  registerTools(server, config, sessionStore);
  registerResources(server, config);
  registerPrompts(server, config);
  return server;
}

export function createHttpHandlers(
  sessionStore: SessionStore,
  config: ServerConfig,
  transports: TransportRegistry = globalTransports
) {
  async function handlePost(req: Request, res: Response): Promise<void> {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    try {
      let transport: StreamableHTTPServerTransport;

      if (sessionId && transports.has(sessionId)) {
        transport = transports.get(sessionId)!;
      } else if (!sessionId && isInitializeRequest(req.body)) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (newSessionId) => {
            transports.set(newSessionId, transport);
            sessionStore.ensure(newSessionId);
            console.log(`Session initialized: ${newSessionId}`);
          },
        });

        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid) {
            transports.delete(sid);
            sessionStore.delete(sid);
            console.log(`Session closed: ${sid}`);
          }
        };

        const server = createMcpServer(config, sessionStore);
        await server.connect(transport);
      } else {
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Bad Request: No valid session ID provided',
          },
          id: null,
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('Error handling MCP POST request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  }

  async function handleGet(req: Request, res: Response): Promise<void> {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    if (!sessionId || !transports.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Invalid or missing session ID',
        },
        id: null,
      });
      return;
    }

    try {
      const transport = transports.get(sessionId)!;
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error('Error handling MCP GET request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  }

  async function handleDelete(req: Request, res: Response): Promise<void> {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    if (!sessionId || !transports.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Invalid or missing session ID',
        },
        id: null,
      });
      return;
    }

    try {
      const transport = transports.get(sessionId)!;
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error('Error handling MCP DELETE request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  }

  return {
    handlePost,
    handleGet,
    handleDelete,
    transports,
  };
}

export function getTransports(): TransportRegistry {
  return globalTransports;
}
