import { randomUUID } from 'node:crypto';

import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { loadRuntimeConfig } from './config.js';
import { createMcpDeleteHandler, createMcpGetHandler, createMcpPostHandler } from './httpHandlers.js';
import { createSessionStore } from './sessionStore.js';
import { registerApiTestingTools } from './toolHandlers.js';

const runtimeConfig = loadRuntimeConfig();
const sessionStore = createSessionStore();

const createServer = () => {
  const server = new McpServer(
    { name: 'api-testing-server', version: '1.0.0' },
    { capabilities: { logging: {} } }
  );
  registerApiTestingTools(server, { runtimeConfig, sessions: sessionStore });
  return server;
};

const app = express();
app.use(express.json());

const transports: Record<string, StreamableHTTPServerTransport> = {};

const createTransport = (): StreamableHTTPServerTransport => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    onsessioninitialized: (sessionId) => {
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

app.listen(runtimeConfig.mcpPort, runtimeConfig.mcpHost, (error) => {
  if (error) {
    console.error('Failed to start server:', error);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
  console.log(
    `MCP API Testing Server listening on http://${runtimeConfig.mcpHost}:${runtimeConfig.mcpPort}/mcp`
  );
  if (runtimeConfig.apiTestAllowedHosts.size === 0) {
    console.warn('MCP_API_TEST_ALLOWED_HOSTS is empty; api.request will reject all URLs.');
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
