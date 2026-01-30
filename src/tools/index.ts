import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';
import type { SessionStore } from '../../types/session.js';
import { registerApiRequestTool } from './registerApiRequest.js';
import { registerApiAssertTool } from './registerApiAssert.js';
import { registerApiCollectionTool } from './registerApiCollection.js';
import { registerApiAuthTools } from './registerApiAuth.js';

function createSessionStateGetter(sessionStore: SessionStore) {
  return (sessionId: string | undefined) => {
    if (!sessionId) {
      throw new Error('Session ID is required');
    }
    const state = sessionStore.get(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return state;
  };
}

export function registerTools(
  server: McpServer,
  config: ServerConfig,
  sessionStore: SessionStore
): void {
  const getSessionState = createSessionStateGetter(sessionStore);

  registerApiRequestTool(server, config, getSessionState);
  registerApiAssertTool(server);
  registerApiCollectionTool(server, config, getSessionState);
  registerApiAuthTools(server, getSessionState);
}
