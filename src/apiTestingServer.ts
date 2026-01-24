import express from 'express';

const app = express();
app.use(express.json());

app.all('/mcp', (_req, res) => {
  res.status(501).json({ error: 'Starter: implement increment01.' });
});

const host = '127.0.0.1';
const port = 3000;

app.listen(port, host, (error) => {
  if (error) {
    console.error('Failed to start server:', error);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
  console.log(`MCP API Testing Server starter listening on http://${host}:${port}/mcp`);
});
