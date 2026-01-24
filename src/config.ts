import { parseAllowedHosts } from './apiTestingTools.js';
import type { ApiTestingConfig } from './apiTestingTools.js';

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BODY_BYTES = 1_048_576;
const DEFAULT_ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export type RuntimeConfig = {
    mcpPort: number;
    mcpHost: string;
    apiTestBaseUrl?: string;
    apiTestAllowedHosts: Set<string>;
    apiTestTimeoutMs: number;
    apiTestMaxBodyBytes: number;
    apiTestAllowedMethods: Set<string>;
    apiDocsPath?: string;
};

export const parseAllowedMethods = (value: string | undefined): Set<string> => {
    const raw = value?.split(',') ?? DEFAULT_ALLOWED_METHODS;
    return new Set(raw.map(method => method.trim().toUpperCase()).filter(Boolean));
};

export const loadRuntimeConfig = (env: NodeJS.ProcessEnv = process.env): RuntimeConfig => {
    const mcpPort = env.MCP_PORT ? Number.parseInt(env.MCP_PORT, 10) : 3000;
    const mcpHost = env.MCP_HOST ?? '127.0.0.1';
    const apiTestTimeoutMs = env.MCP_API_TEST_TIMEOUT_MS
        ? Number.parseInt(env.MCP_API_TEST_TIMEOUT_MS, 10)
        : DEFAULT_TIMEOUT_MS;
    const apiTestMaxBodyBytes = env.MCP_API_TEST_MAX_BODY_BYTES
        ? Number.parseInt(env.MCP_API_TEST_MAX_BODY_BYTES, 10)
        : DEFAULT_MAX_BODY_BYTES;

    return {
        mcpPort,
        mcpHost,
        apiTestBaseUrl: env.MCP_API_TEST_BASE_URL,
        apiDocsPath: env.MCP_API_TEST_DOCS_PATH,
        apiTestAllowedHosts: parseAllowedHosts(env.MCP_API_TEST_ALLOWED_HOSTS),
        apiTestTimeoutMs,
        apiTestMaxBodyBytes,
        apiTestAllowedMethods: parseAllowedMethods(env.MCP_API_TEST_ALLOWED_METHODS)
    };
};

export const buildApiTestingConfig = (config: RuntimeConfig): ApiTestingConfig => ({
    baseUrl: config.apiTestBaseUrl,
    allowedHosts: config.apiTestAllowedHosts,
    timeoutMs: config.apiTestTimeoutMs,
    maxBodyBytes: config.apiTestMaxBodyBytes,
    allowedMethods: config.apiTestAllowedMethods
});
