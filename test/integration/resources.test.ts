import { writeFile, unlink, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createMcpTestClient, type McpTestClient } from '../helpers/mcpTestClient.js';

describe('Resources Integration', () => {
  let client: McpTestClient;

  beforeAll(async () => {
    client = createMcpTestClient({
      allowedHosts: ['example.com'],
    });
  });

  afterAll(async () => {
    await client.cleanup();
  });

  afterEach(() => client.cleanupTransports());

  describe('api-docs resource', () => {
    it('lists the api-docs resource', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.listResources(sessionId);

      expect(result.resources).toContainEqual(
        expect.objectContaining({
          uri: 'docs://api-docs',
          name: 'api-docs',
        })
      );
    });

    it('returns helpful message when docsPath is not configured', async () => {
      const sessionId = await client.initializeSession();

      const result = await client.readResource(sessionId, 'docs://api-docs');

      expect(result.contents).toHaveLength(1);
      expect(result.contents[0].text).toContain('No API documentation path configured');
      expect(result.contents[0].text).toContain('MCP_API_TEST_DOCS_PATH');
    });
  });
});

describe('Resources Integration with docs file', () => {
  let client: McpTestClient;
  let tempDir: string;
  let docsFilePath: string;

  beforeAll(async () => {
    tempDir = join(tmpdir(), `mcp-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });

    docsFilePath = join(tempDir, 'api-docs.md');
    await writeFile(docsFilePath, '# Test API Documentation\n\nThis is test content.');

    client = createMcpTestClient({
      allowedHosts: ['example.com'],
      docsPath: docsFilePath,
    });
  });

  afterAll(async () => {
    await client.cleanup();
    try {
      await unlink(docsFilePath);
    } catch {}
  });

  afterEach(() => client.cleanupTransports());

  it('reads documentation from configured file', async () => {
    const sessionId = await client.initializeSession();

    const result = await client.readResource(sessionId, 'docs://api-docs');

    expect(result.contents).toHaveLength(1);
    expect(result.contents[0].text).toBe('# Test API Documentation\n\nThis is test content.');
  });
});

describe('Resources Integration with missing docs file', () => {
  let client: McpTestClient;

  beforeAll(async () => {
    client = createMcpTestClient({
      allowedHosts: ['example.com'],
      docsPath: '/nonexistent/path/to/docs.md',
    });
  });

  afterAll(async () => {
    await client.cleanup();
  });

  afterEach(() => client.cleanupTransports());

  it('returns error message when docs file is missing', async () => {
    const sessionId = await client.initializeSession();

    const result = await client.readResource(sessionId, 'docs://api-docs');

    expect(result.contents).toHaveLength(1);
    expect(result.contents[0].text).toContain('Unable to read API documentation');
    expect(result.contents[0].text).toContain('/nonexistent/path/to/docs.md');
  });
});
