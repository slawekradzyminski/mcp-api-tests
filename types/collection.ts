import type { ApiRequestInput, ApiResponse } from './api.js';
import type { AssertionExpectations, AssertionResult } from './assertions.js';

export interface CollectionStep {
  name?: string;
  request: ApiRequestInput;
  assert?: AssertionExpectations;
}

export interface CollectionStepResult {
  name?: string;
  request: ApiRequestInput;
  response?: ApiResponse;
  error?: string;
  assertResult?: AssertionResult;
}

export interface CollectionInput {
  steps: CollectionStep[];
  continueOnError?: boolean;
}

export interface CollectionResult {
  pass: boolean;
  steps: CollectionStepResult[];
  stepsExecuted: number;
  stepsPassed: number;
  stepsFailed: number;
}
