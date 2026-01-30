import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';

describe('Prompts Integration', () => {
  let client: McpTestClient;

  beforeAll(async () => {
    client = createMcpTestClient({
      allowedHosts: ['example.com'],
      baseUrl: 'http://localhost:4001',
    });
  });

  afterAll(async () => {
    await client.cleanup();
  });

  afterEach(() => client.cleanupTransports());

  describe('exploratory-api-plan prompt', () => {
    it('lists the exploratory-api-plan prompt', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.listPrompts(sessionId);

      expect(result.prompts).toContainEqual(
        expect.objectContaining({
          name: 'exploratory-api-plan',
          description: expect.stringContaining('exploratory test plan'),
        })
      );
    });

    it('has focusArea as optional argument', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.listPrompts(sessionId);
      const prompt = result.prompts.find((p) => p.name === 'exploratory-api-plan');

      expect(prompt?.arguments).toContainEqual(
        expect.objectContaining({
          name: 'focusArea',
          required: false,
        })
      );
    });

    it('returns prompt without focusArea', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.getPrompt(sessionId, 'exploratory-api-plan');

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].role).toBe('user');
      expect(result.messages[0].content.text).toContain('Base URL: http://localhost:4001');
      expect(result.messages[0].content.text).toContain('api.request');
      expect(result.messages[0].content.text).toContain('api.assert');
      expect(result.messages[0].content.text).toContain('api.auth.set');
    });

    it('returns prompt with focusArea', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.getPrompt(sessionId, 'exploratory-api-plan', {
        focusArea: 'authentication',
      });

      expect(result.messages[0].content.text).toContain('Focus Area: authentication');
      expect(result.messages[0].content.text).toContain('"authentication"');
    });

    it('handles missing base URL', async () => {
      const noBaseUrlClient = createMcpTestClient({
        allowedHosts: ['example.com'],
        baseUrl: undefined,
      });

      try {
        const sessionId = await noBaseUrlClient.initializeSession();

        const result = await noBaseUrlClient.getPrompt(sessionId, 'exploratory-api-plan');

        expect(result.messages[0].content.text).toContain('No base URL configured');
      } finally {
        await noBaseUrlClient.cleanup();
      }
    });
  });
});
