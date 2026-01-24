import type { ApiRequestInput, ApiResponse } from './apiTestingTools.js';
import { performApiRequest } from './apiTestingTools.js';
import type { ApiTestingConfig, ApiAuthState } from './apiTestingTools.js';

export const apiRequestSummary = (response: ApiResponse): string =>
    `${response.method} ${response.url} -> ${response.status} (${response.timingMs}ms, ${response.bodyBytes} bytes)`;

export const performApiRequestWithConfig = async (
    input: ApiRequestInput,
    config: ApiTestingConfig,
    authState?: ApiAuthState
): Promise<ApiResponse> => performApiRequest(input, config, authState);
