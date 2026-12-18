import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { AccountPage } from '../../../src/espo/account-page.js';
import { accountContactsApi, accountRowLink } from '../../../src/espo/selectors.js';
import { respondWith } from '../../support/driver.js';
import { accountFactory, contactFactory } from '../../support/factories.js';

describe('AccountPage', () => {
  let driver: MockProxy<PageDriver>;
  let subject: AccountPage;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new AccountPage(driver);
  });

  it('Can_open_an_account_from_the_results_and_return_its_contacts', async () => {
    const account = accountFactory.build();
    const contacts = contactFactory.buildList(2);
    respondWith(driver, { total: contacts.length, list: contacts });

    // When
    const actual = await subject.open(account);

    // Then
    expect(actual).toEqual(contacts);
    expect(driver.waitForApiJson).toHaveBeenCalledExactlyOnceWith(
      'GET',
      accountContactsApi(account.id),
      expect.any(Function),
    );
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(accountRowLink(account.id));
  });
});
