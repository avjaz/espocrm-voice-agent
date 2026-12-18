import { INITIAL_SESSION, type SessionState } from '../../src/agent/session-state.js';
import { SessionStore } from '../../src/agent/session-store.js';
import type { AccountMatch, ContactRef } from '../../src/espo/types.js';
import { someDuration, someFutureInstant } from './data.js';

/** A real store, started from the initial state with `change` applied. */
export function storeWith(change: Partial<SessionState> = {}): SessionStore {
  const store = new SessionStore();
  store.update(() => ({ ...INITIAL_SESSION, ...change }));
  return store;
}

/** A session with the call form open on `account` and every field filled in. */
export function filledForm(account: AccountMatch, contact: ContactRef): Partial<SessionState> {
  return {
    screen: { kind: 'form', account },
    contacts: [contact],
    draft: { contact, start: someFutureInstant(), durationMinutes: someDuration() },
    formVersion: 3,
  };
}

/** `filledForm`, read back to the user, who has since said `lastUserText`. */
export function readyToSave(
  account: AccountMatch,
  contact: ContactRef,
  lastUserText: string,
): Partial<SessionState> {
  return {
    ...filledForm(account, contact),
    checkedVersion: 3,
    checkedAtTurn: 4,
    userTurns: 5,
    lastUserText,
  };
}
