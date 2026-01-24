import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { buildApiTestingConfig, loadRuntimeConfig } from './config.js';
import { buildRequestUrl } from './apiTestingTools.js';
import { createMcpDeleteHandler, createMcpGetHandler, createMcpPostHandler } from './httpHandlers.js';
import { registerApiDocsResource, registerApiTestingTools, registerExploratoryPrompt } from './toolHandlers.js';
import { createSessionStore } from './sessionStore.js';

const runtimeConfig = loadRuntimeConfig();
const sessionStore = createSessionStore();

const readApiDocs = async (_uri: string) => {
    if (!runtimeConfig.apiDocsPath) {
        return null;
    }
    return await readFile(runtimeConfig.apiDocsPath, 'utf8');
};

const createServer = () => {
    const server = new McpServer({ name: 'api-testing-server', version: '1.0.0' }, { capabilities: { logging: {} } });
    const toolContext = { runtimeConfig, sessions: sessionStore, readApiDocs };
    registerApiTestingTools(server, toolContext);
    registerApiDocsResource(server, toolContext);
    registerExploratoryPrompt(server, toolContext);
    return server;
};

const app = express();
app.use(express.json());

const transports: Record<string, StreamableHTTPServerTransport> = {};

const createTransport = (): StreamableHTTPServerTransport => {
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: sessionId => {
            transports[sessionId] = transport;
            sessionStore.ensure(sessionId);
        }
    });
    return transport;
};

const mcpPostHandler = createMcpPostHandler({
    transports,
    sessions: sessionStore,
    createServer,
    createTransport
});
const mcpGetHandler = createMcpGetHandler({ transports });
const mcpDeleteHandler = createMcpDeleteHandler({ transports });

app.post('/mcp', mcpPostHandler);
app.get('/mcp', mcpGetHandler);
app.delete('/mcp', mcpDeleteHandler);

app.listen(runtimeConfig.mcpPort, runtimeConfig.mcpHost, error => {
    if (error) {
        console.error('Failed to start server:', error);
        // eslint-disable-next-line unicorn/no-process-exit
        process.exit(1);
    }
    console.log(`MCP API Testing Server listening on http://${runtimeConfig.mcpHost}:${runtimeConfig.mcpPort}/mcp`);
    if (runtimeConfig.apiTestAllowedHosts.size === 0) {
        console.warn('MCP_API_TEST_ALLOWED_HOSTS is empty; api.request will reject all URLs.');
    }
    if (runtimeConfig.apiTestBaseUrl) {
        try {
            const base = buildRequestUrl('/', runtimeConfig.apiTestBaseUrl);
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
