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

export const jsonPathExpectationSchema = z.object({
    path: z.string().describe('JSON Pointer, e.g. /data/id'),
    equals: z.unknown().optional(),
    contains: z.string().optional(),
    exists: z.boolean().optional()
});

export const apiAssertExpectationsSchema = z.object({
    status: z.union([z.number(), z.array(z.number())]).optional(),
    headerContains: z.record(z.string(), z.string()).optional(),
    bodyContains: z.union([z.string(), z.array(z.string())]).optional(),
    jsonPath: z.array(jsonPathExpectationSchema).optional()
});

export const apiAssertSchema = {
    response: z.object(apiResponseSchema),
    expectations: apiAssertExpectationsSchema
};

export const apiCollectionSchema = {
    steps: z
        .array(
            z.object({
                name: z.string().optional(),
                request: z.object(apiRequestSchema),
                assert: apiAssertExpectationsSchema.optional()
            })
        )
        .min(1),
    continueOnError: z.boolean().optional()
};

export const apiAuthSetSchema = {
    headers: z.record(z.string(), z.string()).describe('Headers to store for subsequent requests')
};

export const apiAuthClearSchema = {
    names: z.array(z.string()).optional()
};

export const exploratoryPromptArgsSchema = {
    baseUrl: z.string().optional(),
    focus: z.string().optional()
};
