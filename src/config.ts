export type RuntimeConfig = {
  mcpPort: number;
  mcpHost: string;
  apiTestAllowedHosts: Set<string>;
};

export const parseAllowedHosts = (value: string | undefined): Set<string> => {
  if (!value) {
    return new Set();
  }
  const entries = value
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return new Set(entries);
};

export const loadRuntimeConfig = (env: NodeJS.ProcessEnv = process.env): RuntimeConfig => {
  const mcpPort = env.MCP_PORT ? Number.parseInt(env.MCP_PORT, 10) : 3000;
  const mcpHost = env.MCP_HOST ?? '127.0.0.1';

  return {
    mcpPort,
    mcpHost,
    apiTestAllowedHosts: parseAllowedHosts(env.MCP_API_TEST_ALLOWED_HOSTS)
  };
};
