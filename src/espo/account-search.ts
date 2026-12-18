import type { PageDriver } from '../browser/page-driver.js';
import { logger } from '../common/logger.js';
import { toAccountMatches } from '../mapping/espo-mappers.js';
import type { AccountFinder } from './ports.js';
import { ACCOUNT_LIST, API, ROUTES } from './selectors.js';
import type { AccountMatch } from './types.js';

const log = logger.child({ module: 'account-search' });

export class AccountSearch implements AccountFinder {
  constructor(private readonly driver: PageDriver) {}

  async find(query: string): Promise<readonly AccountMatch[]> {
    const wanted = query.trim();
    if (wanted === '') {
      log.info('Skipping account search for a blank name');
      return [];
    }
    await this.driver.goto(ROUTES.accountList);
    await this.driver.waitFor(ACCOUNT_LIST.searchInput);
    await this.driver.fill(ACCOUNT_LIST.searchInput, wanted);
    const body = await this.driver.waitForApiJson(
      'GET',
      API.accountList,
      () => this.driver.press(ACCOUNT_LIST.searchInput, 'Enter'),
      { 'whereGroup[0][value]': wanted },
    );
    const matches = toAccountMatches(body);
    log.info({ query: wanted, count: matches.length }, 'Searched accounts');
    return matches;
  }
}
