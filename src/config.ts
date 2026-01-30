import type { ServerConfig } from '../types/config.js';

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 3000;
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

function parseAllowedHosts(value: string | undefined): string[] {
  if (!value || value.trim() === '') {
    return [];
  }
  return value
    .split(',')
    .map((host) => host.trim())
    .filter((host) => host.length > 0);
}

function parsePositiveInt(value: string | undefined, defaultValue: number): number {
  if (!value) return defaultValue;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed <= 0 ? defaultValue : parsed;
}

export function loadConfig(): ServerConfig {
  const host = process.env.MCP_HOST ?? DEFAULT_HOST;
  const port = Number.parseInt(process.env.MCP_PORT ?? String(DEFAULT_PORT), 10);
  const allowedHosts = parseAllowedHosts(process.env.MCP_API_TEST_ALLOWED_HOSTS);
  const baseUrl = process.env.MCP_API_TEST_BASE_URL || undefined;
  const timeoutMs = parsePositiveInt(process.env.MCP_API_TEST_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const maxBodyBytes = parsePositiveInt(process.env.MCP_API_TEST_MAX_BODY_BYTES, DEFAULT_MAX_BODY_BYTES);
  const docsPath = process.env.MCP_API_TEST_DOCS_PATH || undefined;

  if (allowedHosts.length === 0) {
    console.warn(
      'Warning: MCP_API_TEST_ALLOWED_HOSTS is not set or empty. ' +
        'The server will reject all outbound API requests until this is configured.'
    );
  }

  return {
    host,
    port: Number.isNaN(port) ? DEFAULT_PORT : port,
    allowedHosts,
    baseUrl,
    timeoutMs,
    maxBodyBytes,
    docsPath,
  };
}
