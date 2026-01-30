import type { ServerConfig } from '../types/config.js';

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 3000;

function parseAllowedHosts(value: string | undefined): string[] {
  if (!value || value.trim() === '') {
    return [];
  }
  return value
    .split(',')
    .map((host) => host.trim())
    .filter((host) => host.length > 0);
}

export function loadConfig(): ServerConfig {
  const host = process.env.MCP_HOST ?? DEFAULT_HOST;
  const port = Number.parseInt(process.env.MCP_PORT ?? String(DEFAULT_PORT), 10);
  const allowedHosts = parseAllowedHosts(process.env.MCP_API_TEST_ALLOWED_HOSTS);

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
  };
}
