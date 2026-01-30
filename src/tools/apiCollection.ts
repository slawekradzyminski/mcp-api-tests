import type { ServerConfig } from '../../types/config.js';
import type { ApiRequestInput } from '../../types/api.js';
import type {
  CollectionStep,
  CollectionStepResult,
  CollectionResult,
} from '../../types/collection.js';
import type { SessionState } from '../../types/session.js';
import { executeApiRequest, ApiRequestError } from './apiRequest.js';
import { assertResponse } from './apiAssert.js';

function mergeHeaders(
  sessionAuth: Record<string, string>,
  requestHeaders?: Record<string, string>
): Record<string, string> {
  const merged: Record<string, string> = {};

  for (const [key, value] of Object.entries(sessionAuth)) {
    merged[key.toLowerCase()] = value;
  }

  if (requestHeaders) {
    for (const [key, value] of Object.entries(requestHeaders)) {
      merged[key.toLowerCase()] = value;
    }
  }

  return merged;
}

async function executeStep(
  step: CollectionStep,
  config: ServerConfig,
  sessionState: SessionState
): Promise<CollectionStepResult> {
  const result: CollectionStepResult = {
    name: step.name,
    request: step.request,
  };

  const requestWithAuth: ApiRequestInput = {
    ...step.request,
    headers: mergeHeaders(sessionState.authHeaders, step.request.headers),
  };

  try {
    const response = await executeApiRequest(requestWithAuth, config);
    result.response = response;

    if (step.assert) {
      result.assertResult = assertResponse(
        {
          status: response.status,
          headers: response.headers,
          bodyText: response.bodyText,
          bodyJson: response.bodyJson,
        },
        step.assert
      );
    }
  } catch (error) {
    if (error instanceof ApiRequestError) {
      result.error = `[${error.code}]: ${error.message}`;
    } else if (error instanceof Error) {
      result.error = error.message;
    } else {
      result.error = 'Unknown error';
    }
  }

  return result;
}

function isStepPassed(result: CollectionStepResult): boolean {
  if (result.error) return false;
  if (result.assertResult && !result.assertResult.pass) return false;
  return true;
}

export async function runCollection(
  steps: CollectionStep[],
  config: ServerConfig,
  sessionState: SessionState,
  continueOnError: boolean = false
): Promise<CollectionResult> {
  const results: CollectionStepResult[] = [];
  let stepsExecuted = 0;
  let stepsPassed = 0;
  let stepsFailed = 0;

  for (const step of steps) {
    const result = await executeStep(step, config, sessionState);
    results.push(result);
    stepsExecuted++;

    if (isStepPassed(result)) {
      stepsPassed++;
    } else {
      stepsFailed++;
      if (!continueOnError) {
        break;
      }
    }
  }

  return {
    pass: stepsFailed === 0,
    steps: results,
    stepsExecuted,
    stepsPassed,
    stepsFailed,
  };
}
