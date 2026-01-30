import type { SessionState } from '../../types/session.js';

export function setAuthHeaders(
  sessionState: SessionState,
  headers: Record<string, string>
): string[] {
  const setHeaders: string[] = [];

  for (const [key, value] of Object.entries(headers)) {
    const normalizedKey = key.toLowerCase();
    sessionState.authHeaders[normalizedKey] = value;
    setHeaders.push(normalizedKey);
  }

  return setHeaders;
}

export function clearAuthHeaders(
  sessionState: SessionState,
  headerNames?: string[]
): string[] {
  const clearedHeaders: string[] = [];

  if (headerNames === undefined || headerNames.length === 0) {
    clearedHeaders.push(...Object.keys(sessionState.authHeaders));
    sessionState.authHeaders = {};
  } else {
    for (const name of headerNames) {
      const normalizedName = name.toLowerCase();
      if (normalizedName in sessionState.authHeaders) {
        delete sessionState.authHeaders[normalizedName];
        clearedHeaders.push(normalizedName);
      }
    }
  }

  return clearedHeaders;
}
