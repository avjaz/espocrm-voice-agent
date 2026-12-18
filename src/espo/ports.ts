import type { DurationMinutes } from './duration.js';
import type { AccountMatch, CallFormState, ContactRef, SavedCall } from './types.js';

/** Searches the Accounts list the way a person would, returning what the list shows. */
export interface AccountFinder {
  find(query: string): Promise<readonly AccountMatch[]>;
}

/** Opens an account from the search results and returns the contacts its page lists. */
export interface AccountOpener {
  open(account: AccountMatch): Promise<readonly ContactRef[]>;
}

/** The Schedule Call popup on an account page. */
export interface CallForm {
  open(): Promise<void>;
  setName(name: string): Promise<void>;
  setStart(start: Date): Promise<void>;
  setDuration(minutes: DurationMinutes): Promise<void>;
  addContact(contact: ContactRef): Promise<void>;
  removeContact(contactId: string): Promise<void>;
  readBack(): Promise<CallFormState>;
  /** Saves and returns the new call's id. */
  save(): Promise<string>;
  cancel(): Promise<void>;
}

export interface CallReader {
  get(callId: string): Promise<SavedCall>;
}

export interface CallCalendar {
  /** Opens the calendar on the call's week and highlights it; false if it isn't shown. */
  showCall(call: SavedCall): Promise<boolean>;
}
