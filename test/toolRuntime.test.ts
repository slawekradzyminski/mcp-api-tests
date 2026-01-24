import { describe, expect, it } from 'vitest';

import { apiRequestSummary } from '../src/toolRuntime.js';

describe('toolRuntime', () => {
    it('formats request summary', () => {
        const summary = apiRequestSummary({
            status: 200,
            ok: true,
            headers: {},
            bodyText: '',
            timingMs: 123,
            url: 'http://example.com',
            method: 'GET',
            bodyBytes: 10
        });
        expect(summary).toContain('GET http://example.com -> 200');
    });
});
