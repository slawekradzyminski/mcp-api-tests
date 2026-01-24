import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import type { CallToolResult, GetPromptResult, ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import type { Request, Response } from 'express';
import * as z from 'zod/v4';

import type { ApiAssertExpectations, ApiRequestInput, ApiResponse, ApiTestingConfig } from './apiTestingTools.js';
import { assertResponse, buildRequestUrl, parseAllowedHosts, performApiRequest, runCollection } from './apiTestingTools.js';

type SessionState = {
    authHeaders: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BODY_BYTES = 1_048_576;
const DEFAULT_ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const MCP_PORT = process.env.MCP_PORT ? Number.parseInt(process.env.MCP_PORT, 10) : 3000;
const MCP_HOST = process.env.MCP_HOST ?? '127.0.0.1';

const API_TEST_BASE_URL = process.env.MCP_API_TEST_BASE_URL;
const API_TEST_ALLOWED_HOSTS = parseAllowedHosts(process.env.MCP_API_TEST_ALLOWED_HOSTS);
const API_TEST_TIMEOUT_MS = process.env.MCP_API_TEST_TIMEOUT_MS
    ? Number.parseInt(process.env.MCP_API_TEST_TIMEOUT_MS, 10)
    : DEFAULT_TIMEOUT_MS;
const API_TEST_MAX_BODY_BYTES = process.env.MCP_API_TEST_MAX_BODY_BYTES
    ? Number.parseInt(process.env.MCP_API_TEST_MAX_BODY_BYTES, 10)
    : DEFAULT_MAX_BODY_BYTES;
const API_TEST_ALLOWED_METHODS = new Set(
    (process.env.MCP_API_TEST_ALLOWED_METHODS?.split(',') ?? DEFAULT_ALLOWED_METHODS).map(method => method.trim().toUpperCase())
);
const API_DOCS_PATH = process.env.MCP_API_TEST_DOCS_PATH;

const buildConfig = (): ApiTestingConfig => ({
    baseUrl: API_TEST_BASE_URL,
    allowedHosts: API_TEST_ALLOWED_HOSTS,
    timeoutMs: API_TEST_TIMEOUT_MS,
    maxBodyBytes: API_TEST_MAX_BODY_BYTES,
    allowedMethods: API_TEST_ALLOWED_METHODS
});

const apiRequestSchema = {
    method: z.string().describe('HTTP method, e.g. GET'),
    url: z.string().describe('Absolute URL or path relative to MCP_API_TEST_BASE_URL'),
    headers: z.record(z.string(), z.string()).optional(),
    query: z.record(z.string(), z.string()).optional(),
    body: z.unknown().optional(),
    timeoutMs: z.number().int().positive().optional(),
    followRedirects: z.boolean().optional()
};

const apiResponseSchema = {
    status: z.number(),
    ok: z.boolean(),
    headers: z.record(z.string(), z.string()),
    bodyText: z.string(),
    bodyJson: z.unknown().optional(),
    timingMs: z.number(),
    url: z.string(),
    method: z.string(),
    bodyBytes: z.number()
};

const jsonPathExpectationSchema = z.object({
    path: z.string().describe('JSON Pointer, e.g. /data/id'),
    equals: z.unknown().optional(),
    contains: z.string().optional(),
    exists: z.boolean().optional()
});

const apiAssertExpectationsSchema = z.object({
    status: z.union([z.number(), z.array(z.number())]).optional(),
    headerContains: z.record(z.string(), z.string()).optional(),
    bodyContains: z.union([z.string(), z.array(z.string())]).optional(),
    jsonPath: z.array(jsonPathExpectationSchema).optional()
});

const apiAssertSchema = {
    response: z.object(apiResponseSchema),
    expectations: apiAssertExpectationsSchema
};

const apiCollectionSchema = {
    steps: z
        .array(
            z.object({
                name: z.string().optional(),
                request: z.object(apiRequestSchema),
                assert: apiAssertExpectationsSchema.optional()
            })
        )
        .min(1),
    continueOnError: z.boolean().optional()
};

const apiAuthSetSchema = {
    headers: z.record(z.string(), z.string()).describe('Headers to store for subsequent requests')
};

const apiAuthClearSchema = {
    names: z.array(z.string()).optional()
};

const apiRequestSummary = (response: ApiResponse): string =>
    `${response.method} ${response.url} -> ${response.status} (${response.timingMs}ms, ${response.bodyBytes} bytes)`;

const createServer = () => {
    const server = new McpServer({ name: 'api-testing-server', version: '1.0.0' }, { capabilities: { logging: {} } });

    server.registerTool(
        'api.request',
        {
            title: 'API Request',
            description: 'Perform a single HTTP request against an allowlisted API.',
            inputSchema: apiRequestSchema,
            outputSchema: apiResponseSchema
        },
        async (input, extra): Promise<CallToolResult> => {
            const config = buildConfig();
            const sessionState = sessionStates[extra.sessionId ?? ''];
            const response = await performApiRequest(input as ApiRequestInput, config, sessionState);
            return {
                content: [{ type: 'text', text: apiRequestSummary(response) }],
                structuredContent: response
            };
        }
    );

    server.registerTool(
        'api.assert',
        {
            title: 'API Assertion',
            description: 'Assert expectations against an API response.',
            inputSchema: apiAssertSchema
        },
        async ({ response, expectations }): Promise<CallToolResult> => {
            const result = assertResponse(response as ApiResponse, expectations as ApiAssertExpectations);
            return {
                content: [
                    {
                        type: 'text',
                        text: result.pass ? 'Assertions passed.' : `Assertions failed:\n- ${result.failures.join('\n- ')}`
                    }
                ],
                structuredContent: result
            };
        }
    );

    server.registerTool(
        'api.collection.run',
        {
            title: 'Run API Collection',
            description: 'Execute a list of API requests and optional assertions.',
            inputSchema: apiCollectionSchema
        },
        async ({ steps, continueOnError }, extra): Promise<CallToolResult> => {
            const config = buildConfig();
            const sessionState = sessionStates[extra.sessionId ?? ''];
            const result = await runCollection(steps, config, sessionState, continueOnError ?? false);
            return {
                content: [
                    {
                        type: 'text',
                        text: result.pass ? 'Collection completed successfully.' : 'Collection completed with failures.'
                    }
                ],
                structuredContent: result
            };
        }
    );

    server.registerTool(
        'api.auth.set',
        {
            title: 'Set Auth Headers',
            description: 'Store headers to apply to subsequent requests in this MCP session.',
            inputSchema: apiAuthSetSchema
        },
        async ({ headers }, extra): Promise<CallToolResult> => {
            const sessionId = extra.sessionId ?? '';
            const sessionState = ensureSessionState(sessionId);
            for (const [key, value] of Object.entries(headers)) {
                sessionState.authHeaders[key.toLowerCase()] = value;
            }
            return {
                content: [{ type: 'text', text: `Stored ${Object.keys(headers).length} auth headers.` }],
                structuredContent: { headers: sessionState.authHeaders }
            };
        }
    );

    server.registerTool(
        'api.auth.clear',
        {
            title: 'Clear Auth Headers',
            description: 'Clear stored auth headers for this MCP session.',
            inputSchema: apiAuthClearSchema
        },
        async ({ names }, extra): Promise<CallToolResult> => {
            const sessionId = extra.sessionId ?? '';
            const sessionState = ensureSessionState(sessionId);
            if (names && names.length > 0) {
                for (const name of names) {
                    delete sessionState.authHeaders[name.toLowerCase()];
                }
            } else {
                sessionState.authHeaders = {};
            }
            return {
                content: [{ type: 'text', text: 'Auth headers cleared.' }],
                structuredContent: { headers: sessionState.authHeaders }
            };
        }
    );

    server.registerResource(
        'api-docs',
        'api-docs://local',
        {
            title: 'API Documentation',
            description: 'OpenAPI or API docs text used for agentic testing.',
            mimeType: 'application/json'
        },
        async uri => {
            if (!API_DOCS_PATH) {
                return {
                    contents: [
                        {
                            uri: uri.href,
                            text: 'API docs not configured. Set MCP_API_TEST_DOCS_PATH.'
                        }
                    ]
                } satisfies ReadResourceResult;
            }

            const text = await readFile(API_DOCS_PATH, 'utf8');
            return {
                contents: [{ uri: uri.href, text }]
            } satisfies ReadResourceResult;
        }
    );

    server.registerPrompt(
        'exploratory-api-plan',
        {
            title: 'Exploratory API Test Plan',
            description: 'Generate a focused exploratory API testing plan.',
            argsSchema: {
                baseUrl: z.string().optional(),
                focus: z.string().optional()
            }
        },
        ({ baseUrl, focus }): GetPromptResult => {
            const url = baseUrl ?? API_TEST_BASE_URL ?? '<base-url>';
            const focusArea = focus ? `Focus areas: ${focus}` : 'Focus on critical auth and error paths.';
            return {
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: [
                                'Create an exploratory API test plan for the service.',
                                `Base URL: ${url}`,
                                focusArea,
                                'Use the api-docs resource and call api.request for discovery.',
                                'Start with authentication endpoints if present.'
                            ].join('\n')
                        }
                    }
                ]
            };
        }
    );

    return server;
};

const sessionStates: Record<string, SessionState> = {};

const ensureSessionState = (sessionId: string): SessionState => {
    if (!sessionStates[sessionId]) {
        sessionStates[sessionId] = { authHeaders: {} };
    }
    return sessionStates[sessionId]!;
};

const app = express();
app.use(express.json());

const transports: Record<string, StreamableHTTPServerTransport> = {};

const createTransport = (): StreamableHTTPServerTransport => {
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: sessionId => {
            transports[sessionId] = transport;
            ensureSessionState(sessionId);
        }
    });
    return transport;
};

const mcpPostHandler = async (req: Request, res: Response) => {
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
                    delete sessionStates[sid];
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

const mcpGetHandler = async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
        res.status(400).send('Invalid or missing session ID');
        return;
    }
    const transport = transports[sessionId]!;
    await transport.handleRequest(req, res);
};

const mcpDeleteHandler = async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
        res.status(400).send('Invalid or missing session ID');
        return;
    }
    const transport = transports[sessionId]!;
    await transport.handleRequest(req, res);
};

app.post('/mcp', mcpPostHandler);
app.get('/mcp', mcpGetHandler);
app.delete('/mcp', mcpDeleteHandler);

app.listen(MCP_PORT, MCP_HOST, error => {
    if (error) {
        console.error('Failed to start server:', error);
        // eslint-disable-next-line unicorn/no-process-exit
        process.exit(1);
    }
    console.log(`MCP API Testing Server listening on http://${MCP_HOST}:${MCP_PORT}/mcp`);
    if (API_TEST_ALLOWED_HOSTS.size === 0) {
        console.warn('MCP_API_TEST_ALLOWED_HOSTS is empty; api.request will reject all URLs.');
    }
    if (API_TEST_BASE_URL) {
        try {
            const base = buildRequestUrl('/', API_TEST_BASE_URL);
            console.log(`Base URL: ${base.toString()}`);
        } catch (error) {
            console.warn(`Invalid MCP_API_TEST_BASE_URL: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
});

process.on('SIGINT', async () => {
    for (const sessionId of Object.keys(transports)) {
        try {
            await transports[sessionId]!.close();
        } catch (error) {
            console.error(`Error closing transport for session ${sessionId}:`, error);
        }
    }
    process.exit(0);
});
