import { describe, expect, it } from 'vitest';

import { loadRuntimeConfig, parseAllowedHosts } from '../src/config.js';

describe('parseAllowedHosts', () => {
  it('returns empty set when value is missing', () => {
    const result = parseAllowedHosts(undefined);
    expect(result.size).toBe(0);
  });

  it('normalizes and trims hosts', () => {
    const result = parseAllowedHosts('Example.com, localhost:4001 ,  ');
    expect(result.has('example.com')).toBe(true);
    expect(result.has('localhost:4001')).toBe(true);
  });
});

describe('loadRuntimeConfig', () => {
  it('uses defaults when env is empty', () => {
    const config = loadRuntimeConfig({});
    expect(config.mcpPort).toBe(3000);
    expect(config.mcpHost).toBe('127.0.0.1');
  });

  it('reads MCP_HOST and MCP_PORT from env', () => {
    const config = loadRuntimeConfig({
      MCP_HOST: '0.0.0.0',
      MCP_PORT: '8080',
      MCP_API_TEST_ALLOWED_HOSTS: 'localhost'
    });
    expect(config.mcpHost).toBe('0.0.0.0');
    expect(config.mcpPort).toBe(8080);
    expect(config.apiTestAllowedHosts.has('localhost')).toBe(true);
  });
});
