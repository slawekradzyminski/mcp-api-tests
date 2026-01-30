import type {
  AssertionExpectations,
  AssertionResult,
  JsonPathExpectation,
} from '../../types/assertions.js';

export function resolveJsonPointer(obj: unknown, pointer: string): { found: boolean; value: unknown } {
  if (pointer === '' || pointer === '/') {
    return { found: true, value: obj };
  }

  if (!pointer.startsWith('/')) {
    return { found: false, value: undefined };
  }

  const tokens = pointer
    .slice(1)
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'));

  let current: unknown = obj;

  for (const token of tokens) {
    if (current === null || current === undefined) {
      return { found: false, value: undefined };
    }

    if (Array.isArray(current)) {
      const index = Number.parseInt(token, 10);
      if (Number.isNaN(index) || index < 0 || index >= current.length) {
        return { found: false, value: undefined };
      }
      current = current[index];
    } else if (typeof current === 'object') {
      const record = current as Record<string, unknown>;
      if (!(token in record)) {
        return { found: false, value: undefined };
      }
      current = record[token];
    } else {
      return { found: false, value: undefined };
    }
  }

  return { found: true, value: current };
}

export function deepEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEquals(item, b[index]));
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const aKeys = Object.keys(aObj);
    const bKeys = Object.keys(bObj);

    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((key) => key in bObj && deepEquals(aObj[key], bObj[key]));
  }

  return false;
}

function assertStatus(
  actual: number,
  expected: number | number[],
  failures: string[]
): void {
  const expectedList = Array.isArray(expected) ? expected : [expected];
  if (!expectedList.includes(actual)) {
    failures.push(
      `Status assertion failed: expected ${expectedList.join(' or ')}, got ${actual}`
    );
  }
}

function assertHeaderContains(
  headers: Record<string, string>,
  expectations: Record<string, string>,
  failures: string[]
): void {
  for (const [headerName, expectedSubstring] of Object.entries(expectations)) {
    const normalizedName = headerName.toLowerCase();
    const actualValue = headers[normalizedName];

    if (actualValue === undefined) {
      failures.push(
        `Header assertion failed: header "${headerName}" not found`
      );
    } else if (!actualValue.includes(expectedSubstring)) {
      failures.push(
        `Header assertion failed: "${headerName}" does not contain "${expectedSubstring}" (actual: "${actualValue}")`
      );
    }
  }
}

function assertBodyContains(
  bodyText: string,
  expected: string | string[],
  failures: string[]
): void {
  const expectedList = Array.isArray(expected) ? expected : [expected];
  for (const substring of expectedList) {
    if (!bodyText.includes(substring)) {
      failures.push(
        `Body assertion failed: body does not contain "${substring}"`
      );
    }
  }
}

function assertJsonPath(
  bodyJson: unknown,
  bodyText: string,
  expectations: JsonPathExpectation[],
  failures: string[]
): void {
  let parsedJson = bodyJson;

  if (parsedJson === undefined) {
    try {
      parsedJson = JSON.parse(bodyText);
    } catch {
      failures.push('JSON assertion failed: body is not valid JSON');
      return;
    }
  }

  for (const expectation of expectations) {
    const { pointer, exists, equals, contains } = expectation;
    const { found, value } = resolveJsonPointer(parsedJson, pointer);

    if (exists !== undefined) {
      if (exists && !found) {
        failures.push(`JSON pointer "${pointer}" assertion failed: path does not exist`);
        continue;
      }
      if (!exists && found) {
        failures.push(`JSON pointer "${pointer}" assertion failed: path exists but expected not to`);
        continue;
      }
    }

    if (equals !== undefined) {
      if (!found) {
        failures.push(`JSON pointer "${pointer}" assertion failed: path does not exist`);
      } else if (!deepEquals(value, equals)) {
        failures.push(
          `JSON pointer "${pointer}" assertion failed: expected ${JSON.stringify(equals)}, got ${JSON.stringify(value)}`
        );
      }
    }

    if (contains !== undefined) {
      if (!found) {
        failures.push(`JSON pointer "${pointer}" assertion failed: path does not exist`);
      } else if (typeof value !== 'string') {
        failures.push(
          `JSON pointer "${pointer}" assertion failed: value is not a string (got ${typeof value})`
        );
      } else if (!value.includes(contains)) {
        failures.push(
          `JSON pointer "${pointer}" assertion failed: "${value}" does not contain "${contains}"`
        );
      }
    }
  }
}

export function assertResponse(
  response: {
    status: number;
    headers: Record<string, string>;
    bodyText: string;
    bodyJson?: unknown;
  },
  expectations: AssertionExpectations
): AssertionResult {
  const failures: string[] = [];

  if (expectations.status !== undefined) {
    assertStatus(response.status, expectations.status, failures);
  }

  if (expectations.headerContains !== undefined) {
    assertHeaderContains(response.headers, expectations.headerContains, failures);
  }

  if (expectations.bodyContains !== undefined) {
    assertBodyContains(response.bodyText, expectations.bodyContains, failures);
  }

  if (expectations.jsonPath !== undefined) {
    assertJsonPath(response.bodyJson, response.bodyText, expectations.jsonPath, failures);
  }

  return {
    pass: failures.length === 0,
    failures,
  };
}
