import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';

import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const APP_BASE_URL = 'http://localhost:4001';

const getFreePort = async (): Promise<number> => {
    const server = createServer();
    server.unref();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') {
        throw new Error('Failed to acquire free port');
    }
    const port = address.port;
    server.close();
    return port;
};

const waitForReady = async (child: ReturnType<typeof spawn>, timeoutMs = 20_000): Promise<void> => {
    const start = Date.now();
    return new Promise((resolveReady, reject) => {
        const onData = (chunk: Buffer) => {
            const text = chunk.toString('utf8');
            if (text.includes('MCP API Testing Server listening')) {
                cleanup();
                resolveReady();
            } else if (Date.now() - start > timeoutMs) {
                cleanup();
                reject(new Error('Timed out waiting for MCP server to start'));
            }
        };
        const onExit = () => {
            cleanup();
            reject(new Error('MCP server exited before ready'));
        };
        const cleanup = () => {
            child.stdout?.off('data', onData);
            child.stderr?.off('data', onData);
            child.off('exit', onExit);
        };
        child.stdout?.on('data', onData);
        child.stderr?.on('data', onData);
        child.on('exit', onExit);
    });
};

describe('E2E API checks (via MCP server)', () => {
    let transport: StreamableHTTPClientTransport;
    let client: Client;
    let serverProcess: ReturnType<typeof spawn>;
    let mcpUrl: string;

    beforeAll(async () => {
        const port = await getFreePort();
        mcpUrl = `http://127.0.0.1:${port}/mcp`;

        const tsxPath = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
        serverProcess = spawn(tsxPath, ['src/apiTestingServer.ts'], {
            cwd: process.cwd(),
            env: {
                ...process.env,
                MCP_PORT: String(port),
                MCP_HOST: '127.0.0.1',
                MCP_API_TEST_BASE_URL: APP_BASE_URL,
                MCP_API_TEST_ALLOWED_HOSTS: 'localhost:4001,127.0.0.1:4001'
            },
            stdio: ['ignore', 'pipe', 'pipe']
        });

        await waitForReady(serverProcess);

        client = new Client({ name: 'e2e-client', version: '1.0.0' }, { capabilities: {} });
        transport = new StreamableHTTPClientTransport(new URL(mcpUrl));
        await client.connect(transport);
    }, 30_000);

    afterAll(async () => {
        if (transport) {
            await transport.close();
        }
        if (serverProcess && !serverProcess.killed) {
            serverProcess.kill('SIGTERM');
        }
    });

    const callTool = async (name: string, args: Record<string, unknown>) => {
        const result = await client.callTool({ name, arguments: args }, CallToolResultSchema);
        return result as typeof result & {
            structuredContent?: Record<string, unknown>;
        };
    };

    const getStatus = (result: {
        content: Array<{ type: string; text?: string }>;
        structuredContent?: Record<string, unknown>;
        isError?: boolean;
    }) => {
        const structured = result.structuredContent;
        if (structured && typeof structured.status === 'number') {
            return structured.status;
        }
        const text = result.content.find(item => item.type === 'text')?.text ?? '';
        const match = text.match(/->\s(\d{3})\b/);
        if (match) {
            return Number.parseInt(match[1], 10);
        }
        const summary = JSON.stringify({ text, structured, isError: result.isError, content: result.content });
        throw new Error(`Unable to determine status from MCP tool result: ${summary}`);
    };

    it('serves OpenAPI docs', async () => {
        const result = await callTool('api.request', { method: 'GET', url: '/v3/api-docs' });
        expect([200, 201]).toContain(getStatus(result));
    });

    it('signs in with admin/admin', async () => {
        const result = await callTool('api.request', {
            method: 'POST',
            url: '/users/signin',
            body: { username: 'admin', password: 'admin' }
        });
        expect(getStatus(result)).toBe(200);
    });

    it('signs up a new user', async () => {
        const username = `agentic_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const payload = {
            username,
            email: `${username}@example.com`,
            password: 'password123',
            firstName: 'Agentic',
            lastName: 'Tester',
            roles: ['ROLE_CLIENT']
        };
        const result = await callTool('api.request', {
            method: 'POST',
            url: '/users/signup',
            body: payload
        });
        expect([200, 201]).toContain(getStatus(result));
    });
});
