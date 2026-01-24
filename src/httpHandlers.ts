import type { Request, Response } from 'express';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';

import type { SessionStore } from './sessionStore.js';

export type TransportRegistry = Record<string, StreamableHTTPServerTransport>;

type HandlerContext = {
    transports: TransportRegistry;
    sessions: SessionStore;
    createServer: () => McpServer;
    createTransport: () => StreamableHTTPServerTransport;
};

export const createMcpPostHandler =
    ({ transports, sessions, createServer, createTransport }: HandlerContext) =>
    async (req: Request, res: Response) => {
        try {
            let transport: StreamableHTTPServerTransport;
            const sessionId = req.headers['mcp-session-id'] as string | undefined;

            if (sessionId && transports[sessionId]) {
                transport = transports[sessionId]!;
            } else if (!sessionId && isInitializeRequest(req.body)) {
                transport = createTransport();

                transport.onclose = () => {
                    const sid = transport.sessionId;
                    if (sid) {
                        delete transports[sid];
                        sessions.clear(sid);
                    }
                };

                const server = createServer();
                await server.connect(transport);
                await transport.handleRequest(req, res, req.body);
                return;
            } else {
                res.status(400).json({
                    jsonrpc: '2.0',
                    error: { code: -32_000, message: 'Bad Request: No valid session ID provided' },
                    id: null
                });
                return;
            }

            await transport.handleRequest(req, res, req.body);
        } catch (error) {
            console.error('Error handling MCP request:', error);
            if (!res.headersSent) {
                res.status(500).json({
                    jsonrpc: '2.0',
                    error: { code: -32_603, message: 'Internal server error' },
                    id: null
                });
            }
        }
    };

export const createMcpGetHandler =
    ({ transports }: Pick<HandlerContext, 'transports'>) =>
    async (req: Request, res: Response) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        if (!sessionId || !transports[sessionId]) {
            res.status(400).send('Invalid or missing session ID');
            return;
        }
        const transport = transports[sessionId]!;
        await transport.handleRequest(req, res);
    };

export const createMcpDeleteHandler =
    ({ transports }: Pick<HandlerContext, 'transports'>) =>
    async (req: Request, res: Response) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        if (!sessionId || !transports[sessionId]) {
            res.status(400).send('Invalid or missing session ID');
            return;
        }
        const transport = transports[sessionId]!;
        await transport.handleRequest(req, res);
    };
