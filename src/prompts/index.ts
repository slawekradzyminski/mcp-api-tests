import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ServerConfig } from '../../types/config.js';

export function registerPrompts(server: McpServer, config: ServerConfig): void {
  server.prompt(
    'exploratory-api-plan',
    'Generate an exploratory test plan for an API. Provides guidance on using the API testing tools.',
    {
      focusArea: z
        .string()
        .optional()
        .describe('Optional area to focus on (e.g., "authentication", "user management", "search")'),
    },
    (args) => {
      const baseUrlInfo = config.baseUrl
        ? `Base URL: ${config.baseUrl}`
        : 'No base URL configured. Use absolute URLs in requests.';

      const focusSection = args.focusArea
        ? `\nFocus Area: ${args.focusArea}\nConcentrate your exploration on endpoints related to "${args.focusArea}".`
        : '';

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `You are exploring an API to understand its capabilities and create test cases.

${baseUrlInfo}${focusSection}

## Available Tools

1. **api.request** - Make HTTP requests to API endpoints
2. **api.assert** - Validate response status, headers, body content, and JSON paths
3. **api.auth.set** - Set authentication headers for the session
4. **api.auth.clear** - Clear authentication headers
5. **api.collection.run** - Execute multiple API requests in sequence

## Recommended Approach

1. Start by reading the \`api-docs\` resource if available
2. Identify key endpoints and their expected inputs/outputs
3. Test authentication flows first (sign up, sign in, token usage)
4. Explore CRUD operations on main resources
5. Test edge cases and error handling
6. Use collections to verify multi-step workflows

## Tips

- Use relative URLs when a base URL is configured
- Set auth headers once with \`api.auth.set\` and they persist across requests
- Include assertions in collection steps for comprehensive testing
- Check both success and error responses

Begin by exploring the API systematically, documenting what you discover.`,
            },
          },
        ],
      };
    }
  );
}
