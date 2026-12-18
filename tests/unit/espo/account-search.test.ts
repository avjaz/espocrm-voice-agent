import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { AccountSearch } from '../../../src/espo/account-search.js';
import { ACCOUNT_LIST, API, ROUTES } from '../../../src/espo/selectors.js';
import { someCompanyName } from '../../support/data.js';
import { respondWith } from '../../support/driver.js';
import { accountFactory } from '../../support/factories.js';

describe('AccountSearch', () => {
  let driver: MockProxy<PageDriver>;
  let subject: AccountSearch;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new AccountSearch(driver);
  });

  it('Can_search_the_account_list_and_return_the_matches_it_loads', async () => {
    const query = someCompanyName();
    const accounts = accountFactory.buildList(2);
    respondWith(driver, { total: accounts.length, list: accounts });

    // When
    const actual = await subject.find(`  ${query} `);

    // Then
    expect(actual).toEqual(accounts);
    expect(driver.goto).toHaveBeenCalledExactlyOnceWith(ROUTES.accountList);
    expect(driver.waitFor).toHaveBeenCalledExactlyOnceWith(ACCOUNT_LIST.searchInput);
    expect(driver.fill).toHaveBeenCalledExactlyOnceWith(ACCOUNT_LIST.searchInput, query);
    expect(driver.waitForApiJson).toHaveBeenCalledExactlyOnceWith(
      'GET',
      API.accountList,
      expect.any(Function),
      { 'whereGroup[0][value]': query },
    );
    expect(driver.press).toHaveBeenCalledExactlyOnceWith(ACCOUNT_LIST.searchInput, 'Enter');
  });

  it('Can_return_no_matches_without_searching_when_the_name_is_blank', async () => {
    // When
    const actual = await subject.find('   ');

    // Then
    expect(actual).toEqual([]);
    expect(driver.goto).not.toHaveBeenCalled();
    expect(driver.fill).not.toHaveBeenCalled();
    expect(driver.waitForApiJson).not.toHaveBeenCalled();
  });
});
