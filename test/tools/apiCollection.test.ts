import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runCollection } from '../../src/tools/apiCollection.js';
import type { ServerConfig } from '../../types/config.js';
import type { SessionState } from '../../types/session.js';

describe('apiCollection', () => {
  let mockServer: Server;
  let mockServerUrl: string;
  let config: ServerConfig;

  beforeAll(() => {
    const mockApp = express();
    mockApp.use(express.json());

    mockApp.get('/api/success', (_req, res) => {
      res.json({ status: 'ok' });
    });

    mockApp.get('/api/fail', (_req, res) => {
      res.status(500).json({ error: 'Internal error' });
    });

    mockApp.get('/api/auth', (req, res) => {
      const authHeader = req.headers.authorization;
      if (authHeader === 'Bearer test-token') {
        res.json({ authenticated: true });
      } else {
        res.status(401).json({ authenticated: false });
      }
    });

    mockServer = mockApp.listen(0);
    const mockAddress = mockServer.address() as AddressInfo;
    mockServerUrl = `http://127.0.0.1:${mockAddress.port}`;

    config = {
      host: '127.0.0.1',
      port: 3000,
      allowedHosts: [`127.0.0.1:${mockAddress.port}`],
      baseUrl: mockServerUrl,
      timeoutMs: 5000,
      maxBodyBytes: 1024 * 1024,
      docsPath: undefined,
    };
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  });

  function createSessionState(): SessionState {
    return { authHeaders: {} };
  }

  describe('runCollection', () => {
    it('executes all steps and returns pass when all succeed', async () => {
      const sessionState = createSessionState();

      const result = await runCollection(
        [
          { name: 'Step 1', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
          { name: 'Step 2', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
        ],
        config,
        sessionState
      );

      expect(result.pass).toBe(true);
      expect(result.stepsExecuted).toBe(2);
      expect(result.stepsPassed).toBe(2);
      expect(result.stepsFailed).toBe(0);
      expect(result.steps).toHaveLength(2);
    });

    it('stops on first failure when continueOnError is false', async () => {
      const sessionState = createSessionState();

      const result = await runCollection(
        [
          { name: 'Pass', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
          {
            name: 'Fail',
            request: { method: 'GET', url: `${mockServerUrl}/api/success` },
            assert: { status: 404 },
          },
          { name: 'Never runs', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
        ],
        config,
        sessionState,
        false
      );

      expect(result.pass).toBe(false);
      expect(result.stepsExecuted).toBe(2);
      expect(result.stepsPassed).toBe(1);
      expect(result.stepsFailed).toBe(1);
      expect(result.steps).toHaveLength(2);
    });

    it('continues on failure when continueOnError is true', async () => {
      const sessionState = createSessionState();

      const result = await runCollection(
        [
          { name: 'Pass', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
          {
            name: 'Fail',
            request: { method: 'GET', url: `${mockServerUrl}/api/success` },
            assert: { status: 404 },
          },
          { name: 'Also pass', request: { method: 'GET', url: `${mockServerUrl}/api/success` } },
        ],
        config,
        sessionState,
        true
      );

      expect(result.pass).toBe(false);
      expect(result.stepsExecuted).toBe(3);
      expect(result.stepsPassed).toBe(2);
      expect(result.stepsFailed).toBe(1);
      expect(result.steps).toHaveLength(3);
    });

    it('includes assertion results for each step', async () => {
      const sessionState = createSessionState();

      const result = await runCollection(
        [
          {
            name: 'With assertion',
            request: { method: 'GET', url: `${mockServerUrl}/api/success` },
            assert: { status: 200, jsonPath: [{ pointer: '/status', equals: 'ok' }] },
          },
        ],
        config,
        sessionState
      );

      expect(result.pass).toBe(true);
      expect(result.steps[0].assertResult).toBeDefined();
      expect(result.steps[0].assertResult?.pass).toBe(true);
    });

    it('reports request errors', async () => {
      const sessionState = createSessionState();

      const result = await runCollection(
        [
          {
            name: 'Bad host',
            request: { method: 'GET', url: 'https://not-allowed.example.com/api' },
          },
        ],
        config,
        sessionState
      );

      expect(result.pass).toBe(false);
      expect(result.steps[0].error).toContain('HOST_NOT_ALLOWED');
    });

    it('merges session auth headers with request headers', async () => {
      const sessionState = createSessionState();
      sessionState.authHeaders = { authorization: 'Bearer test-token' };

      const result = await runCollection(
        [
          {
            name: 'Auth check',
            request: { method: 'GET', url: `${mockServerUrl}/api/auth` },
            assert: { status: 200, jsonPath: [{ pointer: '/authenticated', equals: true }] },
          },
        ],
        config,
        sessionState
      );

      expect(result.pass).toBe(true);
    });

    it('per-request headers override session auth headers', async () => {
      const sessionState = createSessionState();
      sessionState.authHeaders = { authorization: 'Bearer wrong-token' };

      const result = await runCollection(
        [
          {
            name: 'Auth override',
            request: {
              method: 'GET',
              url: `${mockServerUrl}/api/auth`,
              headers: { Authorization: 'Bearer test-token' },
            },
            assert: { status: 200 },
          },
        ],
        config,
        sessionState
      );

      expect(result.pass).toBe(true);
    });
  });
});
