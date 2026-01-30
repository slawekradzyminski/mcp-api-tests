import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp, type AppContext } from '../../src/app.js';
import type { ServerConfig } from '../../types/config.js';

export interface JsonRpcError {
  jsonrpc: string;
  error: { code: number; message: string };
  id: number | null;
}

export interface McpTestClient {
  baseUrl: string;
  context: AppContext;
  server: Server;
  initializeSession(): Promise<string>;
  post(body: object, sessionId?: string, headers?: Record<string, string>): Promise<Response>;
  get(sessionId?: string): Promise<Response>;
  delete(sessionId?: string): Promise<Response>;
  callTool(sessionId: string, toolName: string, args: object): Promise<ToolCallResult>;
  listResources(sessionId: string): Promise<ResourceListResult>;
  readResource(sessionId: string, uri: string): Promise<ResourceReadResult>;
  listPrompts(sessionId: string): Promise<PromptListResult>;
  getPrompt(sessionId: string, name: string, args?: object): Promise<PromptGetResult>;
  cleanup(): Promise<void>;
  cleanupTransports(): Promise<void>;
}

export interface ToolCallResult {
  content: Array<{ type: string; text?: string }>;
  isError?: boolean;
  structuredContent?: unknown;
}

export interface ResourceListResult {
  resources: Array<{ uri: string; name: string; description?: string }>;
}

export interface ResourceReadResult {
  contents: Array<{ uri: string; mimeType?: string; text?: string }>;
}

export interface PromptListResult {
  prompts: Array<{ name: string; description?: string; arguments?: Array<{ name: string; required?: boolean }> }>;
}

export interface PromptGetResult {
  messages: Array<{ role: string; content: { type: string; text?: string } }>;
}

export function createMcpTestClient(configOverrides?: Partial<ServerConfig>): McpTestClient {
  const context = createApp(configOverrides);
  const server = context.app.listen(0);
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const client: McpTestClient = {
    baseUrl,
    context,
    server,

    async initializeSession(): Promise<string> {
      const response = await client.post(createInitializeRequest());
      const sessionId = response.headers.get('mcp-session-id');
      if (!sessionId) throw new Error('No session ID in response');
      return sessionId;
    },

    async post(
      body: object,
      sessionId?: string,
      headers: Record<string, string> = {}
    ): Promise<Response> {
      return fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(sessionId && { 'mcp-session-id': sessionId }),
          ...headers,
        },
        body: JSON.stringify(body),
      });
    },

    async get(sessionId?: string): Promise<Response> {
      return fetch(`${baseUrl}/mcp`, {
        method: 'GET',
        headers: sessionId ? { 'mcp-session-id': sessionId } : {},
      });
    },

    async delete(sessionId?: string): Promise<Response> {
      return fetch(`${baseUrl}/mcp`, {
        method: 'DELETE',
        headers: sessionId ? { 'mcp-session-id': sessionId } : {},
      });
    },

    async callTool(sessionId: string, toolName: string, args: object): Promise<ToolCallResult> {
      const response = await client.post(
        createJsonRpcRequest('tools/call', { name: toolName, arguments: args }, 2),
        sessionId
      );
      const text = await response.text();
      const match = text.match(/^data: (.+)$/m);
      if (!match) throw new Error(`No data in response: ${text}`);
      const parsed = JSON.parse(match[1]) as { result?: ToolCallResult; error?: unknown };
      if (parsed.error) throw new Error(`Tool call error: ${JSON.stringify(parsed.error)}`);
      if (!parsed.result) throw new Error(`No result in response: ${text}`);
      return parsed.result;
    },

    async listResources(sessionId: string): Promise<ResourceListResult> {
      const response = await client.post(
        createJsonRpcRequest('resources/list', {}, 2),
        sessionId
      );
      const text = await response.text();
      const match = text.match(/^data: (.+)$/m);
      if (!match) throw new Error(`No data in response: ${text}`);
      const parsed = JSON.parse(match[1]) as { result?: ResourceListResult; error?: unknown };
      if (parsed.error) throw new Error(`List resources error: ${JSON.stringify(parsed.error)}`);
      if (!parsed.result) throw new Error(`No result in response: ${text}`);
      return parsed.result;
    },

    async readResource(sessionId: string, uri: string): Promise<ResourceReadResult> {
      const response = await client.post(
        createJsonRpcRequest('resources/read', { uri }, 2),
        sessionId
      );
      const text = await response.text();
      const match = text.match(/^data: (.+)$/m);
      if (!match) throw new Error(`No data in response: ${text}`);
      const parsed = JSON.parse(match[1]) as { result?: ResourceReadResult; error?: unknown };
      if (parsed.error) throw new Error(`Read resource error: ${JSON.stringify(parsed.error)}`);
      if (!parsed.result) throw new Error(`No result in response: ${text}`);
      return parsed.result;
    },

    async listPrompts(sessionId: string): Promise<PromptListResult> {
      const response = await client.post(
        createJsonRpcRequest('prompts/list', {}, 2),
        sessionId
      );
      const text = await response.text();
      const match = text.match(/^data: (.+)$/m);
      if (!match) throw new Error(`No data in response: ${text}`);
      const parsed = JSON.parse(match[1]) as { result?: PromptListResult; error?: unknown };
      if (parsed.error) throw new Error(`List prompts error: ${JSON.stringify(parsed.error)}`);
      if (!parsed.result) throw new Error(`No result in response: ${text}`);
      return parsed.result;
    },

    async getPrompt(sessionId: string, name: string, args: object = {}): Promise<PromptGetResult> {
      const response = await client.post(
        createJsonRpcRequest('prompts/get', { name, arguments: args }, 2),
        sessionId
      );
      const text = await response.text();
      const match = text.match(/^data: (.+)$/m);
      if (!match) throw new Error(`No data in response: ${text}`);
      const parsed = JSON.parse(match[1]) as { result?: PromptGetResult; error?: unknown };
      if (parsed.error) throw new Error(`Get prompt error: ${JSON.stringify(parsed.error)}`);
      if (!parsed.result) throw new Error(`No result in response: ${text}`);
      return parsed.result;
    },

    async cleanupTransports(): Promise<void> {
      for (const [, transport] of context.transports.entries()) {
        await transport.close();
      }
      context.transports.clear();
    },

    async cleanup(): Promise<void> {
      await client.cleanupTransports();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };

  return client;
}

export function createInitializeRequest(id = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' },
    },
  };
}

export function createJsonRpcRequest(method: string, params: object = {}, id = 1) {
  return { jsonrpc: '2.0', id, method, params };
}

export async function expectJsonRpcError(
  response: Response,
  statusCode: number,
  messageContains: string
): Promise<JsonRpcError> {
  const body = (await response.json()) as JsonRpcError;
  if (response.status !== statusCode) {
    throw new Error(`Expected status ${statusCode}, got ${response.status}`);
  }
  if (!body.error?.message?.includes(messageContains)) {
    throw new Error(
      `Expected error message to contain "${messageContains}", got "${body.error?.message}"`
    );
  }
  return body;
}
