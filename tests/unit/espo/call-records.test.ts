import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { CallRecords } from '../../../src/espo/call-records.js';
import { someFutureInstant, someId, someString } from '../../support/data.js';

const toApi = (instant: Date): string => instant.toISOString().slice(0, 19).replace('T', ' ');

describe('CallRecords', () => {
  let driver: MockProxy<PageDriver>;
  let subject: CallRecords;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new CallRecords(driver);
  });

  it('Can_read_a_call_through_the_pages_own_api_client', async () => {
    const id = someId();
    const start = someFutureInstant();
    driver.evaluate.mockResolvedValue({
      id,
      name: someString(),
      status: someString(),
      dateStart: toApi(start),
      dateEnd: toApi(start),
      duration: 900,
      parentId: null,
      contactsIds: [],
      contactsNames: {},
    });

    // When
    const actual = await subject.get(id);

    // Then
    expect(actual.id).toBe(id);
    expect(actual.start).toEqual(start);
    expect(driver.evaluate).toHaveBeenCalledExactlyOnceWith(`Espo.Ajax.getRequest("Call/${id}")`);
  });
});
