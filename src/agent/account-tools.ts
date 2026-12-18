import { NoMatchError, ToolRefusal } from '../common/errors.js';
import { logger } from '../common/logger.js';
import type { AccountFinder, AccountOpener } from '../espo/ports.js';
import type { AccountMatch, ContactRef } from '../espo/types.js';
import type { SessionState } from './session-state.js';
import type { SessionStore } from './session-store.js';

const log = logger.child({ module: 'account-tools' });

export interface FoundAccounts {
  readonly matches: readonly AccountMatch[];
}

export interface OpenedAccount {
  readonly account: AccountMatch;
  readonly contacts: readonly ContactRef[];
}

export function refuseWhileFormOpen(state: SessionState): void {
  if (state.screen.kind === 'form') {
    throw new ToolRefusal('The call form is open. Save or cancel it first.');
  }
}

/** Finding and opening accounts, keeping the session's idea of the screen up to date. */
export class AccountTools {
  constructor(
    private readonly store: SessionStore,
    private readonly finder: AccountFinder,
    private readonly opener: AccountOpener,
  ) {}

  async findAccounts(query: string): Promise<FoundAccounts> {
    refuseWhileFormOpen(this.store.state);
    const matches = await this.finder.find(query);
    this.store.update((state) => ({
      ...state,
      screen: { kind: 'results' },
      lastQuery: query,
      candidates: matches,
      contacts: [],
    }));
    return { matches };
  }

  /** Clicks the account in the results, searching again first if the results aren't on screen. */
  async openAccount(accountId: string): Promise<OpenedAccount> {
    const { screen, lastQuery, candidates } = this.store.state;
    refuseWhileFormOpen(this.store.state);
    const account = candidates.find((candidate) => candidate.id === accountId);
    if (account === undefined) {
      throw new ToolRefusal('Unknown account_id. Use an id from the latest find_accounts result.');
    }
    if (screen.kind !== 'results') await this.searchAgainFor(account, lastQuery);
    const contacts = await this.opener.open(account);
    this.store.update((state) => ({ ...state, screen: { kind: 'account', account }, contacts }));
    return { account, contacts };
  }

  private async searchAgainFor(account: AccountMatch, query: string): Promise<void> {
    const matches = await this.finder.find(query);
    this.store.update((state) => ({ ...state, screen: { kind: 'results' }, candidates: matches }));
    if (!matches.some((match) => match.id === account.id)) {
      log.warn({ accountId: account.id, query }, 'Account vanished from the search results');
      throw new NoMatchError(`${account.name} no longer appears when searching "${query}"`, query);
    }
  }
}
