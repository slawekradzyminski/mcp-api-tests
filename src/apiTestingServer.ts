import express from 'express';
import { loadConfig } from './config.js';

const config = loadConfig();

const app = express();
app.use(express.json());

app.all('/mcp', (_req, res) => {
  res.status(501).json({ error: 'MCP transport not yet implemented.' });
});

app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error('Failed to start server:', error);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
  console.log(`MCP API Testing Server listening on http://${config.host}:${config.port}/mcp`);
});
