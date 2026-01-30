import { describe, expect, it } from 'vitest';
import { setAuthHeaders, clearAuthHeaders } from '../../src/tools/apiAuth.js';
import type { SessionState } from '../../types/session.js';

describe('apiAuth', () => {
  function createSessionState(): SessionState {
    return { authHeaders: {} };
  }

  describe('setAuthHeaders', () => {
    it('sets headers with normalized lowercase keys', () => {
      const state = createSessionState();

      const result = setAuthHeaders(state, {
        Authorization: 'Bearer token',
        'X-Custom-Header': 'value',
      });

      expect(result).toEqual(['authorization', 'x-custom-header']);
      expect(state.authHeaders).toEqual({
        authorization: 'Bearer token',
        'x-custom-header': 'value',
      });
    });

    it('overwrites existing headers with same key', () => {
      const state = createSessionState();
      state.authHeaders = { authorization: 'old-token' };

      setAuthHeaders(state, { Authorization: 'new-token' });

      expect(state.authHeaders).toEqual({ authorization: 'new-token' });
    });

    it('preserves existing headers when adding new ones', () => {
      const state = createSessionState();
      state.authHeaders = { authorization: 'token' };

      setAuthHeaders(state, { 'x-api-key': 'key123' });

      expect(state.authHeaders).toEqual({
        authorization: 'token',
        'x-api-key': 'key123',
      });
    });
  });

  describe('clearAuthHeaders', () => {
    it('clears all headers when no names specified', () => {
      const state = createSessionState();
      state.authHeaders = {
        authorization: 'token',
        'x-api-key': 'key',
      };

      const result = clearAuthHeaders(state);

      expect(result).toEqual(['authorization', 'x-api-key']);
      expect(state.authHeaders).toEqual({});
    });

    it('clears all headers when empty array specified', () => {
      const state = createSessionState();
      state.authHeaders = { authorization: 'token' };

      const result = clearAuthHeaders(state, []);

      expect(result).toEqual(['authorization']);
      expect(state.authHeaders).toEqual({});
    });

    it('clears only specified headers', () => {
      const state = createSessionState();
      state.authHeaders = {
        authorization: 'token',
        'x-api-key': 'key',
        'x-custom': 'value',
      };

      const result = clearAuthHeaders(state, ['Authorization', 'x-custom']);

      expect(result).toEqual(['authorization', 'x-custom']);
      expect(state.authHeaders).toEqual({ 'x-api-key': 'key' });
    });

    it('ignores headers that do not exist', () => {
      const state = createSessionState();
      state.authHeaders = { authorization: 'token' };

      const result = clearAuthHeaders(state, ['x-missing']);

      expect(result).toEqual([]);
      expect(state.authHeaders).toEqual({ authorization: 'token' });
    });

    it('returns empty array when no headers to clear', () => {
      const state = createSessionState();

      const result = clearAuthHeaders(state);

      expect(result).toEqual([]);
    });
  });
});
