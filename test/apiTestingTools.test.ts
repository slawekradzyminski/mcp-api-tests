import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ApiTestingConfig } from '../src/apiTestingTools.js';
import {
  assertResponse,
  buildRequestUrl,
  parseAllowedHosts,
  performApiRequest,
  runCollection
} from '../src/apiTestingTools.js';

describe('apiTestingTools', () => {
  let baseUrl: string;
  let server: ReturnType<typeof createServer>;
  let config: ApiTestingConfig;

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url?.startsWith('/ok')) {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'ok', id: 42 }));
        return;
      }
      if (req.url?.startsWith('/echo') && req.method === 'POST') {
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json');
          res.end(Buffer.concat(chunks).toString('utf8'));
        });
        return;
      }
      res.statusCode = 404;
      res.end('not found');
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    const allowlist = parseAllowedHosts(`127.0.0.1,127.0.0.1:${address.port}`);
    config = {
      baseUrl,
      allowedHosts: allowlist,
      timeoutMs: 5000,
      maxBodyBytes: 1024 * 1024,
      allowedMethods: new Set(['GET', 'POST'])
    };
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('builds URLs from base + path', () => {
    const url = buildRequestUrl('/ok', baseUrl, { q: '1' });
    expect(url.toString()).toContain('/ok');
    expect(url.searchParams.get('q')).toBe('1');
  });

  it('performs allowlisted requests', async () => {
    const response = await performApiRequest({ method: 'GET', url: '/ok' }, config);
    expect(response.status).toBe(200);
    expect(response.bodyJson).toEqual({ status: 'ok', id: 42 });
  });

  it('asserts JSON pointer expectations', () => {
    const result = assertResponse(
      {
        status: 200,
        ok: true,
        headers: { 'content-type': 'application/json' },
        bodyText: JSON.stringify({ data: { message: 'hello' } }),
        bodyJson: { data: { message: 'hello' } },
        timingMs: 10,
        url: `${baseUrl}/ok`,
        method: 'GET',
        bodyBytes: 20
      },
      {
        status: 200,
        jsonPath: [{ path: '/data/message', contains: 'hell' }]
      }
    );

    expect(result.pass).toBe(true);
  });

  it('runs collections with assertions', async () => {
    const result = await runCollection(
      [
        {
          name: 'ok',
          request: { method: 'GET', url: '/ok' },
          assert: { status: 200, jsonPath: [{ path: '/status', equals: 'ok' }] }
        }
      ],
      config,
      undefined,
      false
    );

    expect(result.pass).toBe(true);
    expect(result.steps[0]?.assert?.pass).toBe(true);
  });
});
