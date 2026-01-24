import type { CallToolResult, GetPromptResult, ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ApiAssertExpectations, ApiRequestInput, ApiResponse } from './apiTestingTools.js';
import { assertResponse, runCollection } from './apiTestingTools.js';
import type { RuntimeConfig } from './config.js';
import { buildApiTestingConfig } from './config.js';
import type { SessionStore } from './sessionStore.js';
import {
    apiAssertExpectationsSchema,
    apiAssertSchema,
    apiAuthClearSchema,
    apiAuthSetSchema,
    apiCollectionSchema,
    apiRequestSchema,
    apiResponseSchema,
    exploratoryPromptArgsSchema
} from './schemas.js';
import { apiRequestSummary, performApiRequestWithConfig } from './toolRuntime.js';

type ToolContext = {
    runtimeConfig: RuntimeConfig;
    sessions: SessionStore;
    readApiDocs: (uri: string) => Promise<string | null>;
};

export const registerApiTestingTools = (server: McpServer, context: ToolContext) => {
    server.registerTool(
        'api.request',
        {
            title: 'API Request',
            description: 'Perform a single HTTP request against an allowlisted API.',
            inputSchema: apiRequestSchema,
            outputSchema: apiResponseSchema
        },
        async (input, extra): Promise<CallToolResult> => {
            const config = buildApiTestingConfig(context.runtimeConfig);
            const sessionState = context.sessions.get(extra.sessionId ?? '');
            const response = await performApiRequestWithConfig(input as ApiRequestInput, config, sessionState);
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
            const config = buildApiTestingConfig(context.runtimeConfig);
            const sessionState = context.sessions.get(extra.sessionId ?? '');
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
            const sessionState = context.sessions.ensure(sessionId);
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
            const sessionState = context.sessions.ensure(sessionId);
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
};

export const registerApiDocsResource = (server: McpServer, context: ToolContext) => {
    server.registerResource(
        'api-docs',
        'api-docs://local',
        {
            title: 'API Documentation',
            description: 'OpenAPI or API docs text used for agentic testing.',
            mimeType: 'application/json'
        },
        async uri => {
            const text = await context.readApiDocs(uri.href);
            if (!text) {
                return {
                    contents: [
                        {
                            uri: uri.href,
                            text: 'API docs not configured. Set MCP_API_TEST_DOCS_PATH.'
                        }
                    ]
                } satisfies ReadResourceResult;
            }

            return { contents: [{ uri: uri.href, text }] } satisfies ReadResourceResult;
        }
    );
};

export const registerExploratoryPrompt = (server: McpServer, context: ToolContext) => {
    server.registerPrompt(
        'exploratory-api-plan',
        {
            title: 'Exploratory API Test Plan',
            description: 'Generate a focused exploratory API testing plan.',
            argsSchema: exploratoryPromptArgsSchema
        },
        ({ baseUrl, focus }): GetPromptResult => {
            const url = baseUrl ?? context.runtimeConfig.apiTestBaseUrl ?? '<base-url>';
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
};
