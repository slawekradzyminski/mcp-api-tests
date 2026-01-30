import type { SessionState, SessionStore } from '../types/session.js';

export function createSessionStore(): SessionStore {
  const sessions = new Map<string, SessionState>();

  return {
    ensure(sessionId: string): SessionState {
      let session = sessions.get(sessionId);
      if (!session) {
        session = { authHeaders: {} };
        sessions.set(sessionId, session);
      }
      return session;
    },

    get(sessionId: string): SessionState | undefined {
      return sessions.get(sessionId);
    },

    delete(sessionId: string): boolean {
      return sessions.delete(sessionId);
    },
  };
}
