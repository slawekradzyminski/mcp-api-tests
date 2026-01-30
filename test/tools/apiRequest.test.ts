import { describe, expect, it } from 'vitest';
import { resolveUrl, isHostAllowed, ApiRequestError } from '../../src/tools/apiRequest.js';

describe('apiRequest', () => {
  describe('resolveUrl', () => {
    it('resolves absolute HTTP URL', () => {
      const url = resolveUrl('http://example.com/api/test', undefined);
      expect(url.href).toBe('http://example.com/api/test');
    });

    it('resolves absolute HTTPS URL', () => {
      const url = resolveUrl('https://example.com/api/test', undefined);
      expect(url.href).toBe('https://example.com/api/test');
    });

    it('resolves relative URL with base URL', () => {
      const url = resolveUrl('/api/test', 'https://example.com');
      expect(url.href).toBe('https://example.com/api/test');
    });

    it('resolves relative URL with base URL that has path', () => {
      const url = resolveUrl('/api/test', 'https://example.com/v1');
      expect(url.href).toBe('https://example.com/api/test');
    });

    it('throws MISSING_BASE_URL for relative URL without base URL', () => {
      expect(() => resolveUrl('/api/test', undefined)).toThrow(ApiRequestError);
      try {
        resolveUrl('/api/test', undefined);
      } catch (error) {
        expect((error as ApiRequestError).code).toBe('MISSING_BASE_URL');
      }
    });

    it('throws INVALID_URL for malformed URL', () => {
      expect(() => resolveUrl('not-a-url', undefined)).toThrow(ApiRequestError);
      try {
        resolveUrl('not-a-url', undefined);
      } catch (error) {
        expect((error as ApiRequestError).code).toBe('INVALID_URL');
      }
    });

    it('throws INVALID_PROTOCOL for non-http/https URLs', () => {
      expect(() => resolveUrl('ftp://example.com/file', undefined)).toThrow(ApiRequestError);
      try {
        resolveUrl('ftp://example.com/file', undefined);
      } catch (error) {
        expect((error as ApiRequestError).code).toBe('INVALID_PROTOCOL');
      }
    });

    it('appends query parameters', () => {
      const url = resolveUrl('https://example.com/api', undefined, {
        foo: 'bar',
        baz: 'qux',
      });
      expect(url.searchParams.get('foo')).toBe('bar');
      expect(url.searchParams.get('baz')).toBe('qux');
    });

    it('appends query parameters to URL with existing params', () => {
      const url = resolveUrl('https://example.com/api?existing=value', undefined, {
        foo: 'bar',
      });
      expect(url.searchParams.get('existing')).toBe('value');
      expect(url.searchParams.get('foo')).toBe('bar');
    });
  });

  describe('isHostAllowed', () => {
    it('returns false for empty allowlist', () => {
      const url = new URL('https://example.com/api');
      expect(isHostAllowed(url, [])).toBe(false);
    });

    it('allows exact hostname match', () => {
      const url = new URL('https://example.com/api');
      expect(isHostAllowed(url, ['example.com'])).toBe(true);
    });

    it('allows hostname:port match', () => {
      const url = new URL('https://example.com:8080/api');
      expect(isHostAllowed(url, ['example.com:8080'])).toBe(true);
    });

    it('allows bare hostname when URL has default port', () => {
      const url = new URL('https://example.com/api');
      expect(isHostAllowed(url, ['example.com'])).toBe(true);
    });

    it('allows bare hostname when URL has explicit port', () => {
      const url = new URL('https://example.com:443/api');
      expect(isHostAllowed(url, ['example.com'])).toBe(true);
    });

    it('rejects hostname when only different port is allowed', () => {
      const url = new URL('https://example.com:8080/api');
      expect(isHostAllowed(url, ['example.com:9090'])).toBe(false);
    });

    it('rejects unlisted host', () => {
      const url = new URL('https://evil.com/api');
      expect(isHostAllowed(url, ['example.com', 'api.example.com'])).toBe(false);
    });

    it('allows localhost variations', () => {
      const url1 = new URL('http://localhost:3000/api');
      const url2 = new URL('http://127.0.0.1:3000/api');

      expect(isHostAllowed(url1, ['localhost:3000'])).toBe(true);
      expect(isHostAllowed(url2, ['127.0.0.1:3000'])).toBe(true);
    });

    it('checks multiple allowed hosts', () => {
      const url = new URL('https://api.example.com/v1');
      expect(isHostAllowed(url, ['example.com', 'api.example.com', 'test.com'])).toBe(true);
    });
  });
});
