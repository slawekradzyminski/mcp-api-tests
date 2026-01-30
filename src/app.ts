import express from 'express';
import { createHttpHandlers, type TransportRegistry } from './httpHandlers.js';
import { loadConfig } from './config.js';
import { createSessionStore } from './sessionStore.js';
import type { ServerConfig } from '../types/config.js';
import type { SessionStore } from '../types/session.js';

export interface AppContext {
  app: express.Express;
  sessionStore: SessionStore;
  transports: TransportRegistry;
  config: ServerConfig;
}

export function createApp(configOverrides?: Partial<ServerConfig>): AppContext {
  const baseConfig = loadConfig();
  const config = { ...baseConfig, ...configOverrides };
  const sessionStore = createSessionStore();
  const handlers = createHttpHandlers(sessionStore, config);

  const app = express();
  app.use(express.json());

  app.post('/mcp', handlers.handlePost);
  app.get('/mcp', handlers.handleGet);
  app.delete('/mcp', handlers.handleDelete);

  return { app, sessionStore, transports: handlers.transports, config };
}
