import { z } from 'zod';

export const methodSchema = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export const ApiRequestInputSchema = {
  method: methodSchema.describe('HTTP method'),
  url: z.string().describe('URL (absolute or relative to base URL)'),
  headers: z
    .record(z.string(), z.string())
    .optional()
    .describe('Request headers'),
  query: z
    .record(z.string(), z.string())
    .optional()
    .describe('Query parameters'),
  body: z.unknown().optional().describe('Request body (JSON or string)'),
  timeoutMs: z.number().positive().optional().describe('Request timeout in milliseconds'),
  followRedirects: z.boolean().optional().describe('Whether to follow redirects (default: true)'),
};

export const JsonPathExpectationSchema = z.object({
  pointer: z.string().describe('JSON pointer (RFC 6901), e.g. /data/items/0/name'),
  exists: z.boolean().optional().describe('Assert that the path exists (or does not exist)'),
  equals: z.unknown().optional().describe('Assert deep equality with this value'),
  contains: z.string().optional().describe('Assert string value contains this substring'),
});

export const AssertionExpectationsSchema = {
  status: z
    .union([z.number(), z.array(z.number())])
    .optional()
    .describe('Expected status code(s)'),
  headerContains: z
    .record(z.string(), z.string())
    .optional()
    .describe('Headers that should contain the specified substrings'),
  bodyContains: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .describe('Substrings that should be present in the body'),
  jsonPath: z
    .array(JsonPathExpectationSchema)
    .optional()
    .describe('JSON pointer expectations'),
};
