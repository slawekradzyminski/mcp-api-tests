import { describe, expect, it } from 'vitest';

import { buildApiTestingConfig, loadRuntimeConfig, parseAllowedMethods } from '../src/config.js';

describe('config', () => {
    it('parses allowed methods with defaults', () => {
        const methods = parseAllowedMethods(undefined);
        expect(methods.has('GET')).toBe(true);
        expect(methods.has('POST')).toBe(true);
    });

    it('loads runtime config from env', () => {
        const config = loadRuntimeConfig({
            MCP_PORT: '4000',
            MCP_HOST: '0.0.0.0',
            MCP_API_TEST_BASE_URL: 'http://localhost:1234',
            MCP_API_TEST_ALLOWED_HOSTS: 'localhost:1234,example.com',
            MCP_API_TEST_TIMEOUT_MS: '5000',
            MCP_API_TEST_MAX_BODY_BYTES: '2048',
            MCP_API_TEST_ALLOWED_METHODS: 'get,post',
            MCP_API_TEST_DOCS_PATH: '/tmp/docs.json'
        });

        expect(config.mcpPort).toBe(4000);
        expect(config.mcpHost).toBe('0.0.0.0');
        expect(config.apiTestBaseUrl).toBe('http://localhost:1234');
        expect(config.apiTestAllowedHosts.has('localhost:1234')).toBe(true);
        expect(config.apiTestTimeoutMs).toBe(5000);
        expect(config.apiTestMaxBodyBytes).toBe(2048);
        expect(config.apiTestAllowedMethods.has('GET')).toBe(true);
        expect(config.apiDocsPath).toBe('/tmp/docs.json');
    });

    it('builds api testing config', () => {
        const runtime = loadRuntimeConfig({
            MCP_API_TEST_BASE_URL: 'http://localhost:4001',
            MCP_API_TEST_ALLOWED_HOSTS: 'localhost:4001'
        });
        const apiConfig = buildApiTestingConfig(runtime);
        expect(apiConfig.baseUrl).toBe('http://localhost:4001');
        expect(apiConfig.allowedHosts.has('localhost:4001')).toBe(true);
    });
});
