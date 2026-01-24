import * as z from 'zod/v4';

export const apiRequestSchema = {
  method: z.string().describe('HTTP method, e.g. GET'),
  url: z.string().describe('Absolute URL or path relative to MCP_API_TEST_BASE_URL'),
  headers: z.record(z.string(), z.string()).optional(),
  query: z.record(z.string(), z.string()).optional(),
  body: z.unknown().optional(),
  timeoutMs: z.number().int().positive().optional(),
  followRedirects: z.boolean().optional()
};

export const apiResponseSchema = {
  status: z.number(),
  ok: z.boolean(),
  headers: z.record(z.string(), z.string()),
  bodyText: z.string(),
  bodyJson: z.unknown().optional(),
  timingMs: z.number(),
  url: z.string(),
  method: z.string(),
  bodyBytes: z.number()
};
