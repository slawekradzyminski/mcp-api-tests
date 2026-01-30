export interface ApiRequestInput {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
  url: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  followRedirects?: boolean;
}

export interface ApiResponse {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  bodyText: string;
  bodyJson?: unknown;
  bodyBytes: number;
  timingMs: number;
  url: string;
  method: string;
}
