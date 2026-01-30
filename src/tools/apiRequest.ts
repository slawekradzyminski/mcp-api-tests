import type { ServerConfig } from '../../types/config.js';
import type { ApiRequestInput, ApiResponse } from '../../types/api.js';

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export function resolveUrl(
  url: string,
  baseUrl: string | undefined,
  query?: Record<string, string>
): URL {
  let resolved: URL;

  if (url.startsWith('/')) {
    if (!baseUrl) {
      throw new ApiRequestError(
        'Relative URL requires MCP_API_TEST_BASE_URL to be configured',
        'MISSING_BASE_URL'
      );
    }
    resolved = new URL(url, baseUrl);
  } else {
    try {
      resolved = new URL(url);
    } catch {
      throw new ApiRequestError(`Invalid URL: ${url}`, 'INVALID_URL');
    }
  }

  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    throw new ApiRequestError(
      `Only http and https URLs are supported, got: ${resolved.protocol}`,
      'INVALID_PROTOCOL'
    );
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      resolved.searchParams.append(key, value);
    }
  }

  return resolved;
}

export function isHostAllowed(url: URL, allowedHosts: string[]): boolean {
  if (allowedHosts.length === 0) return false;

  const urlHost = url.host;
  const urlHostname = url.hostname;

  for (const allowed of allowedHosts) {
    if (allowed === urlHost || allowed === urlHostname) {
      return true;
    }
  }

  return false;
}

export async function executeApiRequest(
  input: ApiRequestInput,
  config: ServerConfig
): Promise<ApiResponse> {
  const resolvedUrl = resolveUrl(input.url, config.baseUrl, input.query);

  if (!isHostAllowed(resolvedUrl, config.allowedHosts)) {
    throw new ApiRequestError(
      `Host not in allowlist: ${resolvedUrl.host}. ` +
        `Allowed hosts: ${config.allowedHosts.join(', ') || '(none)'}`,
      'HOST_NOT_ALLOWED'
    );
  }

  const timeoutMs = input.timeoutMs ?? config.timeoutMs;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = { ...input.headers };

  let requestBody: string | undefined;
  if (input.body !== undefined && input.method !== 'GET' && input.method !== 'HEAD') {
    if (typeof input.body === 'string') {
      requestBody = input.body;
    } else {
      requestBody = JSON.stringify(input.body);
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
    }
  }

  const startTime = performance.now();

  try {
    const response = await fetch(resolvedUrl.href, {
      method: input.method,
      headers,
      body: requestBody,
      redirect: input.followRedirects === false ? 'manual' : 'follow',
      signal: controller.signal,
    });

    const endTime = performance.now();
    clearTimeout(timeoutId);

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key.toLowerCase()] = value;
    });

    const arrayBuffer = await response.arrayBuffer();
    const bodyBytes = arrayBuffer.byteLength;

    if (bodyBytes > config.maxBodyBytes) {
      throw new ApiRequestError(
        `Response body exceeds maximum size: ${bodyBytes} > ${config.maxBodyBytes} bytes`,
        'BODY_TOO_LARGE'
      );
    }

    const bodyText = new TextDecoder().decode(arrayBuffer);

    let bodyJson: unknown;
    const contentType = responseHeaders['content-type'] || '';
    if (contentType.includes('application/json')) {
      try {
        bodyJson = JSON.parse(bodyText);
      } catch {
        // Not valid JSON, leave bodyJson undefined
      }
    }

    return {
      status: response.status,
      ok: response.ok,
      headers: responseHeaders,
      bodyText,
      bodyJson,
      bodyBytes,
      timingMs: Math.round(endTime - startTime),
      url: resolvedUrl.href,
      method: input.method,
    };
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof ApiRequestError) {
      throw error;
    }

    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new ApiRequestError(`Request timed out after ${timeoutMs}ms`, 'TIMEOUT');
      }
      throw new ApiRequestError(`Request failed: ${error.message}`, 'REQUEST_FAILED');
    }

    throw new ApiRequestError('Request failed with unknown error', 'REQUEST_FAILED');
  }
}
