import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('loadConfig', () => {
    it('uses default host and port when env vars are not set', () => {
      delete process.env.MCP_HOST;
      delete process.env.MCP_PORT;
      delete process.env.MCP_API_TEST_ALLOWED_HOSTS;

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const config = loadConfig();

      expect(config.host).toBe('127.0.0.1');
      expect(config.port).toBe(3000);
      expect(warnSpy).toHaveBeenCalled();
    });

    it('uses custom host and port from env vars', () => {
      process.env.MCP_HOST = '0.0.0.0';
      process.env.MCP_PORT = '8080';
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'example.com';

      const config = loadConfig();

      expect(config.host).toBe('0.0.0.0');
      expect(config.port).toBe(8080);
    });

    it('falls back to default port when MCP_PORT is invalid', () => {
      process.env.MCP_PORT = 'not-a-number';
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'example.com';

      const config = loadConfig();

      expect(config.port).toBe(3000);
    });

    it('parses comma-separated allowed hosts', () => {
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'api.example.com, localhost:3000, test.io';

      const config = loadConfig();

      expect(config.allowedHosts).toEqual(['api.example.com', 'localhost:3000', 'test.io']);
    });

    it('returns empty array and warns when MCP_API_TEST_ALLOWED_HOSTS is not set', () => {
      delete process.env.MCP_API_TEST_ALLOWED_HOSTS;

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const config = loadConfig();

      expect(config.allowedHosts).toEqual([]);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('MCP_API_TEST_ALLOWED_HOSTS is not set or empty')
      );
    });

    it('returns empty array and warns when MCP_API_TEST_ALLOWED_HOSTS is empty string', () => {
      process.env.MCP_API_TEST_ALLOWED_HOSTS = '';

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const config = loadConfig();

      expect(config.allowedHosts).toEqual([]);
      expect(warnSpy).toHaveBeenCalled();
    });

    it('filters out empty entries from allowed hosts', () => {
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'api.example.com,,  , localhost';

      const config = loadConfig();

      expect(config.allowedHosts).toEqual(['api.example.com', 'localhost']);
    });

    it('parses docsPath from MCP_API_TEST_DOCS_PATH', () => {
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'example.com';
      process.env.MCP_API_TEST_DOCS_PATH = '/path/to/api-docs.md';

      const config = loadConfig();

      expect(config.docsPath).toBe('/path/to/api-docs.md');
    });

    it('returns undefined docsPath when MCP_API_TEST_DOCS_PATH is not set', () => {
      process.env.MCP_API_TEST_ALLOWED_HOSTS = 'example.com';
      delete process.env.MCP_API_TEST_DOCS_PATH;

      const config = loadConfig();

      expect(config.docsPath).toBeUndefined();
    });
  });
});
