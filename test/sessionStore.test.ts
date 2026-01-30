import { describe, expect, it } from 'vitest';
import { createSessionStore } from '../src/sessionStore.js';

describe('sessionStore', () => {
  describe('ensure', () => {
    it('creates a new session if it does not exist', () => {
      const store = createSessionStore();
      const session = store.ensure('session-1');

      expect(session).toBeDefined();
      expect(session.authHeaders).toEqual({});
    });

    it('returns the same session on subsequent calls', () => {
      const store = createSessionStore();
      const session1 = store.ensure('session-1');
      session1.authHeaders['Authorization'] = 'Bearer token';

      const session2 = store.ensure('session-1');

      expect(session2).toBe(session1);
      expect(session2.authHeaders['Authorization']).toBe('Bearer token');
    });

    it('creates independent sessions for different IDs', () => {
      const store = createSessionStore();
      const session1 = store.ensure('session-1');
      const session2 = store.ensure('session-2');

      session1.authHeaders['Authorization'] = 'token-1';
      session2.authHeaders['Authorization'] = 'token-2';

      expect(session1.authHeaders['Authorization']).toBe('token-1');
      expect(session2.authHeaders['Authorization']).toBe('token-2');
    });
  });

  describe('get', () => {
    it('returns undefined for non-existent session', () => {
      const store = createSessionStore();
      const session = store.get('non-existent');

      expect(session).toBeUndefined();
    });

    it('returns existing session', () => {
      const store = createSessionStore();
      store.ensure('session-1');

      const session = store.get('session-1');

      expect(session).toBeDefined();
      expect(session?.authHeaders).toEqual({});
    });
  });

  describe('delete', () => {
    it('returns false when deleting non-existent session', () => {
      const store = createSessionStore();
      const result = store.delete('non-existent');

      expect(result).toBe(false);
    });

    it('deletes existing session and returns true', () => {
      const store = createSessionStore();
      store.ensure('session-1');

      const result = store.delete('session-1');

      expect(result).toBe(true);
      expect(store.get('session-1')).toBeUndefined();
    });

    it('does not affect other sessions when deleting one', () => {
      const store = createSessionStore();
      store.ensure('session-1');
      store.ensure('session-2');

      store.delete('session-1');

      expect(store.get('session-1')).toBeUndefined();
      expect(store.get('session-2')).toBeDefined();
    });
  });
});
