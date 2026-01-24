import { isDeepStrictEqual } from 'node:util';

export type ApiRequestInput = {
    method: string;
    url: string;
    headers?: Record<string, string>;
    query?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
    followRedirects?: boolean;
};

export type ApiResponse = {
    status: number;
    ok: boolean;
    headers: Record<string, string>;
    bodyText: string;
    bodyJson?: unknown;
    timingMs: number;
    url: string;
    method: string;
    bodyBytes: number;
};

export type JsonPathExpectation = {
    path: string;
    equals?: unknown;
    contains?: string;
    exists?: boolean;
};

export type ApiAssertExpectations = {
    status?: number | number[];
    headerContains?: Record<string, string>;
    bodyContains?: string | string[];
    jsonPath?: JsonPathExpectation[];
};

export type ApiAssertResult = {
    pass: boolean;
    failures: string[];
};

export type ApiCollectionStep = {
    name?: string;
    request: ApiRequestInput;
    assert?: ApiAssertExpectations;
};

export type ApiCollectionResult = {
    pass: boolean;
    steps: Array<{
        name?: string;
        request: ApiRequestInput;
        response?: ApiResponse;
        assert?: ApiAssertResult;
    }>;
};

export type ApiTestingConfig = {
    baseUrl?: string;
    allowedHosts: Set<string>;
    timeoutMs: number;
    maxBodyBytes: number;
    allowedMethods: Set<string>;
};

export type ApiAuthState = {
    headers: Record<string, string>;
};

const JSON_MIME_RE = /\bapplication\/([a-z.+-]*\+)?json\b/i;

export const parseAllowedHosts = (value: string | undefined): Set<string> => {
    if (!value) {
        return new Set();
    }
    const entries = value
        .split(',')
        .map(entry => entry.trim().toLowerCase())
        .filter(Boolean);
    return new Set(entries);
};

export const isAllowedUrl = (url: URL, allowlist: Set<string>): boolean => {
    if (allowlist.size === 0) {
        return false;
    }
    const host = url.host.toLowerCase();
    const hostname = url.hostname.toLowerCase();
    return allowlist.has(host) || allowlist.has(hostname);
};

export const buildRequestUrl = (inputUrl: string, baseUrl?: string, query?: Record<string, string>): URL => {
    let url: URL;
    if (inputUrl.startsWith('http://') || inputUrl.startsWith('https://')) {
        url = new URL(inputUrl);
    } else {
        if (!baseUrl) {
            throw new Error('Relative URL requires MCP_API_TEST_BASE_URL to be set.');
        }
        url = new URL(inputUrl, baseUrl);
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error(`Unsupported protocol: ${url.protocol}`);
    }

    if (query) {
        for (const [key, value] of Object.entries(query)) {
            url.searchParams.set(key, value);
        }
    }

    return url;
};

const normalizeHeaders = (headers?: Record<string, string>): Record<string, string> => {
    const normalized: Record<string, string> = {};
    if (!headers) {
        return normalized;
    }
    for (const [key, value] of Object.entries(headers)) {
        normalized[key.toLowerCase()] = String(value);
    }
    return normalized;
};

const mergeHeaders = (base: Record<string, string>, override?: Record<string, string>): Headers => {
    const headers = new Headers();
    for (const [key, value] of Object.entries(base)) {
        headers.set(key, value);
    }
    if (override) {
        for (const [key, value] of Object.entries(override)) {
            headers.set(key, value);
        }
    }
    return headers;
};

const coerceBody = (body: unknown, headers: Headers): string | undefined => {
    if (body === undefined || body === null) {
        return undefined;
    }

    if (typeof body === 'string') {
        return body;
    }

    if (body instanceof ArrayBuffer) {
        return Buffer.from(body).toString('utf8');
    }

    if (typeof body === 'object') {
        if (!headers.has('content-type')) {
            headers.set('content-type', 'application/json');
        }
        return JSON.stringify(body);
    }

    return String(body);
};

const readResponseBody = async (response: Response, maxBodyBytes: number): Promise<{ text: string; bytes: number }> => {
    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
        const contentLength = Number.parseInt(contentLengthHeader, 10);
        if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
            throw new Error(`Response body exceeds max size of ${maxBodyBytes} bytes.`);
        }
    }

    if (!response.body) {
        return { text: '', bytes: 0 };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    // eslint-disable-next-line no-constant-condition
    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        if (value) {
            total += value.length;
            if (total > maxBodyBytes) {
                throw new Error(`Response body exceeds max size of ${maxBodyBytes} bytes.`);
            }
            chunks.push(value);
        }
    }

    const buffer = Buffer.concat(chunks);
    return { text: buffer.toString('utf8'), bytes: buffer.length };
};

export const performApiRequest = async (
    input: ApiRequestInput,
    config: ApiTestingConfig,
    authState?: ApiAuthState
): Promise<ApiResponse> => {
    const method = input.method.toUpperCase();
    if (!config.allowedMethods.has(method)) {
        throw new Error(`HTTP method not allowed: ${method}`);
    }

    const url = buildRequestUrl(input.url, config.baseUrl, input.query);

    if (!isAllowedUrl(url, config.allowedHosts)) {
        throw new Error(`URL host not in allowlist: ${url.host}`);
    }

    const requestHeaders = normalizeHeaders(input.headers);
    const authHeaders = normalizeHeaders(authState?.headers);
    const headers = mergeHeaders(authHeaders, requestHeaders);
    const body = coerceBody(input.body, headers);

    const timeoutMs = input.timeoutMs ?? config.timeoutMs;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const start = Date.now();

    try {
        const response = await fetch(url, {
            method,
            headers,
            body,
            redirect: input.followRedirects === false ? 'manual' : 'follow',
            signal: controller.signal
        });

        const { text, bytes } = await readResponseBody(response, config.maxBodyBytes);
        const timingMs = Date.now() - start;
        const responseHeaders: Record<string, string> = {};
        for (const [key, value] of response.headers.entries()) {
            responseHeaders[key.toLowerCase()] = value;
        }

        const contentType = response.headers.get('content-type') ?? '';
        let bodyJson: unknown;
        if (JSON_MIME_RE.test(contentType)) {
            try {
                bodyJson = JSON.parse(text);
            } catch {
                bodyJson = undefined;
            }
        }

        return {
            status: response.status,
            ok: response.ok,
            headers: responseHeaders,
            bodyText: text,
            bodyJson,
            timingMs,
            url: url.toString(),
            method,
            bodyBytes: bytes
        };
    } finally {
        clearTimeout(timeout);
    }
};

const resolveJsonPointer = (value: unknown, pointer: string): unknown => {
    if (!pointer.startsWith('/')) {
        throw new Error(`JSON pointer must start with "/": ${pointer}`);
    }
    const parts = pointer
        .split('/')
        .slice(1)
        .map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'));

    let current: unknown = value;
    for (const part of parts) {
        if (current === null || current === undefined) {
            return undefined;
        }
        if (Array.isArray(current)) {
            const index = Number.parseInt(part, 10);
            current = Number.isNaN(index) ? undefined : current[index];
        } else if (typeof current === 'object') {
            current = (current as Record<string, unknown>)[part];
        } else {
            return undefined;
        }
    }
    return current;
};

export const assertResponse = (response: ApiResponse, expectations: ApiAssertExpectations): ApiAssertResult => {
    const failures: string[] = [];

    if (expectations.status !== undefined) {
        const allowed = Array.isArray(expectations.status) ? expectations.status : [expectations.status];
        if (!allowed.includes(response.status)) {
            failures.push(`Expected status ${allowed.join(', ')}, got ${response.status}`);
        }
    }

    if (expectations.headerContains) {
        for (const [key, value] of Object.entries(expectations.headerContains)) {
            const actual = response.headers[key.toLowerCase()];
            if (!actual || !actual.includes(value)) {
                failures.push(`Expected header ${key} to include "${value}", got "${actual ?? ''}"`);
            }
        }
    }

    if (expectations.bodyContains) {
        const expectedValues = Array.isArray(expectations.bodyContains) ? expectations.bodyContains : [expectations.bodyContains];
        for (const value of expectedValues) {
            if (!response.bodyText.includes(value)) {
                failures.push(`Expected body to include "${value}"`);
            }
        }
    }

    if (expectations.jsonPath && expectations.jsonPath.length > 0) {
        const JSON_PARSE_FAILED = Symbol('json-parse-failed');
        const bodyJson =
            response.bodyJson ??
            (() => {
                try {
                    return JSON.parse(response.bodyText);
                } catch {
                    return JSON_PARSE_FAILED;
                }
            })();

        if (bodyJson === JSON_PARSE_FAILED) {
            failures.push('Expected JSON body but none was parsed.');
        } else {
            for (const expectation of expectations.jsonPath) {
                const actual = resolveJsonPointer(bodyJson, expectation.path);
                if (expectation.exists === true && actual === undefined) {
                    failures.push(`Expected JSON pointer ${expectation.path} to exist`);
                }
                if (expectation.equals !== undefined && !isDeepStrictEqual(actual, expectation.equals)) {
                    failures.push(
                        `Expected JSON pointer ${expectation.path} to equal ${JSON.stringify(
                            expectation.equals
                        )}, got ${JSON.stringify(actual)}`
                    );
                }
                if (expectation.contains !== undefined && (typeof actual !== 'string' || !actual.includes(expectation.contains))) {
                    failures.push(`Expected JSON pointer ${expectation.path} to contain "${expectation.contains}"`);
                }
            }
        }
    }

    return { pass: failures.length === 0, failures };
};

export const runCollection = async (
    steps: ApiCollectionStep[],
    config: ApiTestingConfig,
    authState?: ApiAuthState,
    continueOnError = false
): Promise<ApiCollectionResult> => {
    const results: ApiCollectionResult['steps'] = [];
    let overallPass = true;

    for (const step of steps) {
        try {
            const response = await performApiRequest(step.request, config, authState);
            const assertResult = step.assert ? assertResponse(response, step.assert) : undefined;
            if (assertResult && !assertResult.pass) {
                overallPass = false;
                if (!continueOnError) {
                    results.push({ name: step.name, request: step.request, response, assert: assertResult });
                    break;
                }
            }
            results.push({ name: step.name, request: step.request, response, assert: assertResult });
        } catch (error) {
            overallPass = false;
            results.push({
                name: step.name,
                request: step.request,
                assert: { pass: false, failures: [error instanceof Error ? error.message : String(error)] }
            });
            if (!continueOnError) {
                break;
            }
        }
    }

    return { pass: overallPass, steps: results };
};
