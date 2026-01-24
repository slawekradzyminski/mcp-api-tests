import express from 'express';

import { loadRuntimeConfig } from './config.js';

const runtimeConfig = loadRuntimeConfig();

const app = express();
app.use(express.json());

app.all('/mcp', (_req, res) => {
  res.status(501).json({ error: 'MCP transport not wired yet.' });
});

app.listen(runtimeConfig.mcpPort, runtimeConfig.mcpHost, (error) => {
  if (error) {
    console.error('Failed to start server:', error);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
  console.log(
    `MCP API Testing Server listening on http://${runtimeConfig.mcpHost}:${runtimeConfig.mcpPort}/mcp`
  );
  if (runtimeConfig.apiTestAllowedHosts.size === 0) {
    console.warn('MCP_API_TEST_ALLOWED_HOSTS is empty; api.request will reject all URLs.');
  }
});
