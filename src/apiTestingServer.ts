import { createApp } from './app.js';

const { app, config, transports } = createApp();

const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error('Failed to start server:', error);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
  console.log(`MCP API Testing Server listening on http://${config.host}:${config.port}/mcp`);
});

process.on('SIGINT', async () => {
  console.log('Shutting down server...');
  for (const [sessionId, transport] of transports) {
    try {
      console.log(`Closing transport for session ${sessionId}`);
      await transport.close();
    } catch (error) {
      console.error(`Error closing transport for session ${sessionId}:`, error);
    }
  }
  server.close(() => {
    console.log('Server shutdown complete');
    process.exit(0);
  });
});
