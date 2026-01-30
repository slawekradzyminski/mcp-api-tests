import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';

export interface MockServerContext {
  server: Server;
  url: string;
  port: number;
}

export function createMockServer(): MockServerContext {
  const app = express();
  app.use(express.json());

  app.get('/api/test', (_req, res) => {
    res.json({ message: 'Hello from mock API' });
  });

  app.post('/api/echo', (req, res) => {
    res.json({ received: req.body });
  });

  app.get('/api/slow', async (_req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    res.json({ message: 'slow response' });
  });

  app.get('/api/headers', (req, res) => {
    res.json({ headers: req.headers });
  });

  app.get('/api/query', (req, res) => {
    res.json({ query: req.query });
  });

  const server = app.listen(0);
  const address = server.address() as AddressInfo;
  const port = address.port;
  const url = `http://127.0.0.1:${port}`;

  return { server, url, port };
}

export function closeMockServer(context: MockServerContext): Promise<void> {
  return new Promise<void>((resolve) => context.server.close(() => resolve()));
}
