import { readFile } from 'node:fs/promises';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';

export function registerResources(server: McpServer, config: ServerConfig): void {
  server.resource(
    'api-docs',
    'docs://api-docs',
    {
      description: 'API documentation for the target API. Set MCP_API_TEST_DOCS_PATH to provide a custom docs file.',
      mimeType: 'text/plain',
    },
    async () => {
      if (!config.docsPath) {
        return {
          contents: [
            {
              uri: 'docs://api-docs',
              mimeType: 'text/plain',
              text:
                'No API documentation path configured.\n\n' +
                'To provide API documentation, set the MCP_API_TEST_DOCS_PATH environment variable ' +
                'to the path of a text file containing your API documentation.\n\n' +
                'Example:\n' +
                '  MCP_API_TEST_DOCS_PATH=/path/to/api-docs.md',
            },
          ],
        };
      }

      try {
        const content = await readFile(config.docsPath, 'utf-8');
        return {
          contents: [
            {
              uri: 'docs://api-docs',
              mimeType: 'text/plain',
              text: content,
            },
          ],
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          contents: [
            {
              uri: 'docs://api-docs',
              mimeType: 'text/plain',
              text:
                `Unable to read API documentation from: ${config.docsPath}\n\n` +
                `Error: ${errorMessage}\n\n` +
                'Please ensure the file exists and is readable.',
            },
          ],
        };
      }
    }
  );
}
