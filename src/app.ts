import express from 'express';
import { createHttpHandlers, type TransportRegistry } from './httpHandlers.js';
import { createSessionStore } from './sessionStore.js';
import type { SessionStore } from '../types/session.js';

export interface AppContext {
  app: express.Express;
  sessionStore: SessionStore;
  transports: TransportRegistry;
}

export function createApp(): AppContext {
  const sessionStore = createSessionStore();
  const handlers = createHttpHandlers(sessionStore);

  const app = express();
  app.use(express.json());

  app.post('/mcp', handlers.handlePost);
  app.get('/mcp', handlers.handleGet);
  app.delete('/mcp', handlers.handleDelete);

  return { app, sessionStore, transports: handlers.transports };
}
