export interface SessionState {
  authHeaders: Record<string, string>;
}

export interface SessionStore {
  ensure(sessionId: string): SessionState;
  get(sessionId: string): SessionState | undefined;
  delete(sessionId: string): boolean;
}
