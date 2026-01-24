export type SessionState = {
    authHeaders: Record<string, string>;
};

export type SessionStore = {
    get(sessionId: string): SessionState | undefined;
    ensure(sessionId: string): SessionState;
    clear(sessionId: string): void;
};

export const createSessionStore = (): SessionStore => {
    const sessions: Record<string, SessionState> = {};

    return {
        get(sessionId: string) {
            return sessions[sessionId];
        },
        ensure(sessionId: string) {
            if (!sessions[sessionId]) {
                sessions[sessionId] = { authHeaders: {} };
            }
            return sessions[sessionId]!;
        },
        clear(sessionId: string) {
            delete sessions[sessionId];
        }
    };
};
