import { describe, expect, it } from 'vitest';
import {
  resolveJsonPointer,
  deepEquals,
  assertResponse,
} from '../../src/tools/apiAssert.js';

describe('apiAssert', () => {
  describe('resolveJsonPointer', () => {
    const testObj = {
      foo: 'bar',
      nested: {
        value: 42,
        deep: {
          item: 'found',
        },
      },
      array: [1, 2, { name: 'third' }],
      'special~key': 'tilde',
      'key/with/slashes': 'slashes',
    };

    it('resolves root with empty string', () => {
      const result = resolveJsonPointer(testObj, '');
      expect(result.found).toBe(true);
      expect(result.value).toEqual(testObj);
    });

    it('resolves root with single slash', () => {
      const result = resolveJsonPointer(testObj, '/');
      expect(result.found).toBe(true);
      expect(result.value).toEqual(testObj);
    });

    it('resolves top-level property', () => {
      const result = resolveJsonPointer(testObj, '/foo');
      expect(result.found).toBe(true);
      expect(result.value).toBe('bar');
    });

    it('resolves nested property', () => {
      const result = resolveJsonPointer(testObj, '/nested/value');
      expect(result.found).toBe(true);
      expect(result.value).toBe(42);
    });

    it('resolves deeply nested property', () => {
      const result = resolveJsonPointer(testObj, '/nested/deep/item');
      expect(result.found).toBe(true);
      expect(result.value).toBe('found');
    });

    it('resolves array index', () => {
      const result = resolveJsonPointer(testObj, '/array/0');
      expect(result.found).toBe(true);
      expect(result.value).toBe(1);
    });

    it('resolves object within array', () => {
      const result = resolveJsonPointer(testObj, '/array/2/name');
      expect(result.found).toBe(true);
      expect(result.value).toBe('third');
    });

    it('handles escaped tilde (~0)', () => {
      const result = resolveJsonPointer(testObj, '/special~0key');
      expect(result.found).toBe(true);
      expect(result.value).toBe('tilde');
    });

    it('handles escaped slash (~1)', () => {
      const result = resolveJsonPointer(testObj, '/key~1with~1slashes');
      expect(result.found).toBe(true);
      expect(result.value).toBe('slashes');
    });

    it('returns not found for missing property', () => {
      const result = resolveJsonPointer(testObj, '/missing');
      expect(result.found).toBe(false);
    });

    it('returns not found for missing nested property', () => {
      const result = resolveJsonPointer(testObj, '/nested/missing');
      expect(result.found).toBe(false);
    });

    it('returns not found for out of bounds array index', () => {
      const result = resolveJsonPointer(testObj, '/array/99');
      expect(result.found).toBe(false);
    });

    it('returns not found for invalid pointer (no leading slash)', () => {
      const result = resolveJsonPointer(testObj, 'foo');
      expect(result.found).toBe(false);
    });

    it('returns not found when traversing through primitive', () => {
      const result = resolveJsonPointer(testObj, '/foo/bar');
      expect(result.found).toBe(false);
    });
  });

  describe('deepEquals', () => {
    it('compares primitives', () => {
      expect(deepEquals(1, 1)).toBe(true);
      expect(deepEquals('a', 'a')).toBe(true);
      expect(deepEquals(true, true)).toBe(true);
      expect(deepEquals(1, 2)).toBe(false);
      expect(deepEquals('a', 'b')).toBe(false);
    });

    it('compares null', () => {
      expect(deepEquals(null, null)).toBe(true);
      expect(deepEquals(null, undefined)).toBe(false);
      expect(deepEquals(null, {})).toBe(false);
    });

    it('compares arrays', () => {
      expect(deepEquals([1, 2, 3], [1, 2, 3])).toBe(true);
      expect(deepEquals([1, 2], [1, 2, 3])).toBe(false);
      expect(deepEquals([1, 2, 3], [1, 2])).toBe(false);
      expect(deepEquals([1, 2, 3], [1, 3, 2])).toBe(false);
    });

    it('compares objects', () => {
      expect(deepEquals({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true);
      expect(deepEquals({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
      expect(deepEquals({ a: 1 }, { a: 1, b: 2 })).toBe(false);
      expect(deepEquals({ a: 1, b: 2 }, { a: 1 })).toBe(false);
    });

    it('compares nested structures', () => {
      expect(
        deepEquals({ a: { b: [1, { c: 2 }] } }, { a: { b: [1, { c: 2 }] } })
      ).toBe(true);
      expect(
        deepEquals({ a: { b: [1, { c: 2 }] } }, { a: { b: [1, { c: 3 }] } })
      ).toBe(false);
    });
  });

  describe('assertResponse', () => {
    const baseResponse = {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-custom': 'test-value' },
      bodyText: '{"message":"Hello","count":42}',
      bodyJson: { message: 'Hello', count: 42 },
    };

    describe('status assertions', () => {
      it('passes when status matches single value', () => {
        const result = assertResponse(baseResponse, { status: 200 });
        expect(result.pass).toBe(true);
        expect(result.failures).toHaveLength(0);
      });

      it('passes when status matches one of multiple values', () => {
        const result = assertResponse(baseResponse, { status: [200, 201] });
        expect(result.pass).toBe(true);
      });

      it('fails when status does not match', () => {
        const result = assertResponse(baseResponse, { status: 404 });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('expected 404');
        expect(result.failures[0]).toContain('got 200');
      });

      it('fails when status does not match any in list', () => {
        const result = assertResponse(baseResponse, { status: [201, 204] });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('201 or 204');
      });
    });

    describe('headerContains assertions', () => {
      it('passes when header contains substring', () => {
        const result = assertResponse(baseResponse, {
          headerContains: { 'content-type': 'json' },
        });
        expect(result.pass).toBe(true);
      });

      it('fails when header does not contain substring', () => {
        const result = assertResponse(baseResponse, {
          headerContains: { 'content-type': 'xml' },
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('does not contain "xml"');
      });

      it('fails when header is missing', () => {
        const result = assertResponse(baseResponse, {
          headerContains: { 'x-missing': 'value' },
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('not found');
      });

      it('handles case-insensitive header names', () => {
        const result = assertResponse(baseResponse, {
          headerContains: { 'Content-Type': 'json' },
        });
        expect(result.pass).toBe(true);
      });
    });

    describe('bodyContains assertions', () => {
      it('passes when body contains single substring', () => {
        const result = assertResponse(baseResponse, {
          bodyContains: 'Hello',
        });
        expect(result.pass).toBe(true);
      });

      it('passes when body contains all substrings', () => {
        const result = assertResponse(baseResponse, {
          bodyContains: ['Hello', '42'],
        });
        expect(result.pass).toBe(true);
      });

      it('fails when body does not contain substring', () => {
        const result = assertResponse(baseResponse, {
          bodyContains: 'Goodbye',
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('does not contain "Goodbye"');
      });

      it('fails when body missing one of multiple substrings', () => {
        const result = assertResponse(baseResponse, {
          bodyContains: ['Hello', 'Missing'],
        });
        expect(result.pass).toBe(false);
        expect(result.failures).toHaveLength(1);
      });
    });

    describe('jsonPath assertions', () => {
      it('passes when path exists', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/message', exists: true }],
        });
        expect(result.pass).toBe(true);
      });

      it('passes when path does not exist (expecting false)', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/missing', exists: false }],
        });
        expect(result.pass).toBe(true);
      });

      it('fails when path should exist but does not', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/missing', exists: true }],
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('does not exist');
      });

      it('passes when value equals expected', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/count', equals: 42 }],
        });
        expect(result.pass).toBe(true);
      });

      it('fails when value does not equal expected', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/count', equals: 100 }],
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('expected 100');
        expect(result.failures[0]).toContain('got 42');
      });

      it('passes when string value contains substring', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/message', contains: 'ell' }],
        });
        expect(result.pass).toBe(true);
      });

      it('fails when string value does not contain substring', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/message', contains: 'xyz' }],
        });
        expect(result.pass).toBe(false);
      });

      it('fails when contains used on non-string', () => {
        const result = assertResponse(baseResponse, {
          jsonPath: [{ pointer: '/count', contains: '4' }],
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('not a string');
      });

      it('reports JSON parse failure when bodyJson is undefined and body is invalid', () => {
        const invalidResponse = {
          ...baseResponse,
          bodyText: 'not json',
          bodyJson: undefined,
        };
        const result = assertResponse(invalidResponse, {
          jsonPath: [{ pointer: '/foo', exists: true }],
        });
        expect(result.pass).toBe(false);
        expect(result.failures[0]).toContain('not valid JSON');
      });
    });

    describe('multiple assertions', () => {
      it('passes when all assertions pass', () => {
        const result = assertResponse(baseResponse, {
          status: 200,
          headerContains: { 'content-type': 'json' },
          bodyContains: 'Hello',
          jsonPath: [{ pointer: '/count', equals: 42 }],
        });
        expect(result.pass).toBe(true);
        expect(result.failures).toHaveLength(0);
      });

      it('collects all failures', () => {
        const result = assertResponse(baseResponse, {
          status: 404,
          headerContains: { 'x-missing': 'value' },
          bodyContains: 'Missing',
          jsonPath: [{ pointer: '/missing', exists: true }],
        });
        expect(result.pass).toBe(false);
        expect(result.failures).toHaveLength(4);
      });
    });
  });
});
