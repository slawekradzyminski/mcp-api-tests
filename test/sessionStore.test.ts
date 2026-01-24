import { describe, expect, it } from 'vitest';

import { createSessionStore } from '../src/sessionStore.js';

describe('sessionStore', () => {
    it('creates and reuses session state', () => {
        const store = createSessionStore();
        const first = store.ensure('abc');
        first.authHeaders.authorization = 'token';
        const second = store.ensure('abc');
        expect(second.authHeaders.authorization).toBe('token');
        expect(store.get('abc')).toBe(second);
    });

    it('clears session state', () => {
        const store = createSessionStore();
        store.ensure('abc');
        store.clear('abc');
        expect(store.get('abc')).toBeUndefined();
    });
});
