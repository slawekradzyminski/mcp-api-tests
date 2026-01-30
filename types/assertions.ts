export interface JsonPathExpectation {
  pointer: string;
  exists?: boolean;
  equals?: unknown;
  contains?: string;
}

export interface AssertionExpectations {
  status?: number | number[];
  headerContains?: Record<string, string>;
  bodyContains?: string | string[];
  jsonPath?: JsonPathExpectation[];
}

export interface AssertionInput {
  response: {
    status: number;
    headers: Record<string, string>;
    bodyText: string;
    bodyJson?: unknown;
  };
  expectations: AssertionExpectations;
}

export interface AssertionResult {
  pass: boolean;
  failures: string[];
}
