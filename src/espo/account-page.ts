import type { PageDriver } from '../browser/page-driver.js';
import { logger } from '../common/logger.js';
import { toContactRefs } from '../mapping/espo-mappers.js';
import type { AccountOpener } from './ports.js';
import { accountContactsApi, accountRowLink } from './selectors.js';
import type { AccountMatch, ContactRef } from './types.js';

const log = logger.child({ module: 'account-page' });

export class AccountPage implements AccountOpener {
  constructor(private readonly driver: PageDriver) {}

  /** Clicks the account in the search results, as a person would, and reads its contacts. */
  async open(account: AccountMatch): Promise<readonly ContactRef[]> {
    const body = await this.driver.waitForApiJson('GET', accountContactsApi(account.id), () =>
      this.driver.click(accountRowLink(account.id)),
    );
    const contacts = toContactRefs(body);
    log.info({ accountId: account.id, count: contacts.length }, 'Opened account');
    return contacts;
  }
}
