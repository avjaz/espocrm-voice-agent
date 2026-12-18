import type { MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../src/browser/page-driver.js';

/** Makes waitForApiJson run the action it is given, then resolve with `body`. */
export function respondWith(driver: MockProxy<PageDriver>, body: unknown): void {
  driver.waitForApiJson.mockImplementation(async (_method, _path, action) => {
    await action();
    return body;
  });
}
