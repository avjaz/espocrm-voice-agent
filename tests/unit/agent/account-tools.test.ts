import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { AccountTools } from '../../../src/agent/account-tools.js';
import { NoMatchError, ToolRefusal } from '../../../src/common/errors.js';
import type { AccountFinder, AccountOpener } from '../../../src/espo/ports.js';
import { someId, someString } from '../../support/data.js';
import { accountFactory, contactFactory } from '../../support/factories.js';
import { storeWith } from '../../support/session.js';

describe('AccountTools', () => {
  let finder: MockProxy<AccountFinder>;
  let opener: MockProxy<AccountOpener>;

  beforeEach(() => {
    finder = mock<AccountFinder>();
    opener = mock<AccountOpener>();
  });

  it('Can_find_accounts_and_remember_the_results', async () => {
    const store = storeWith({ contacts: contactFactory.buildList(2) });
    const query = someString();
    const matches = accountFactory.buildList(2);
    finder.find.mockResolvedValue(matches);

    // When
    const actual = await new AccountTools(store, finder, opener).findAccounts(query);

    // Then
    expect(actual).toEqual({ matches });
    expect(finder.find).toHaveBeenCalledExactlyOnceWith(query);
    expect(store.state).toMatchObject({
      screen: { kind: 'results' },
      lastQuery: query,
      candidates: matches,
      contacts: [],
    });
  });

  it('Can_refuse_to_search_while_the_call_form_is_open', async () => {
    const store = storeWith({ screen: { kind: 'form', account: accountFactory.build() } });

    // When
    const actual = new AccountTools(store, finder, opener).findAccounts(someString());

    // Then
    await expect(actual).rejects.toThrow(ToolRefusal);
    expect(finder.find).not.toHaveBeenCalled();
  });

  it('Can_open_an_account_from_the_results_on_screen', async () => {
    const account = accountFactory.build();
    const store = storeWith({
      screen: { kind: 'results' },
      candidates: [accountFactory.build(), account],
    });
    const contacts = contactFactory.buildList(2);
    opener.open.mockResolvedValue(contacts);

    // When
    const actual = await new AccountTools(store, finder, opener).openAccount(account.id);

    // Then
    expect(actual).toEqual({ account, contacts });
    expect(finder.find).not.toHaveBeenCalled();
    expect(opener.open).toHaveBeenCalledExactlyOnceWith(account);
    expect(store.state).toMatchObject({ screen: { kind: 'account', account }, contacts });
  });

  it('Can_search_again_before_opening_when_the_results_are_off_screen', async () => {
    const account = accountFactory.build();
    const query = someString();
    const store = storeWith({
      screen: { kind: 'account', account: accountFactory.build() },
      lastQuery: query,
      candidates: [account],
    });
    const fresh = [accountFactory.build(), account];
    finder.find.mockResolvedValue(fresh);
    opener.open.mockResolvedValue([]);

    // When
    await new AccountTools(store, finder, opener).openAccount(account.id);

    // Then
    expect(finder.find).toHaveBeenCalledExactlyOnceWith(query);
    expect(opener.open).toHaveBeenCalledExactlyOnceWith(account);
    expect(store.state).toMatchObject({ screen: { kind: 'account', account }, candidates: fresh });
  });

  it('Can_report_an_account_that_vanished_from_the_results', async () => {
    const account = accountFactory.build();
    const store = storeWith({ lastQuery: someString(), candidates: [account] });
    finder.find.mockResolvedValue(accountFactory.buildList(1));

    // When
    const actual = new AccountTools(store, finder, opener).openAccount(account.id);

    // Then
    await expect(actual).rejects.toThrow(NoMatchError);
    expect(opener.open).not.toHaveBeenCalled();
  });

  it('Can_refuse_an_account_id_that_was_not_in_the_results', async () => {
    const store = storeWith({
      screen: { kind: 'results' },
      candidates: accountFactory.buildList(2),
    });

    // When
    const actual = new AccountTools(store, finder, opener).openAccount(someId());

    // Then
    await expect(actual).rejects.toThrow(/^Unknown account_id/);
    expect(opener.open).not.toHaveBeenCalled();
  });

  it('Can_refuse_to_open_an_account_while_the_call_form_is_open', async () => {
    const account = accountFactory.build();
    const store = storeWith({ screen: { kind: 'form', account }, candidates: [account] });

    // When
    const actual = new AccountTools(store, finder, opener).openAccount(account.id);

    // Then
    await expect(actual).rejects.toThrow(ToolRefusal);
  });
});
