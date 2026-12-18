import type { DurationMinutes } from '../espo/duration.js';
import type { AccountMatch, CallDraft, ContactRef } from '../espo/types.js';

/** Where the browser is, as far as the tools are concerned. */
export type Screen =
  | { readonly kind: 'other' }
  | { readonly kind: 'results' }
  | { readonly kind: 'account'; readonly account: AccountMatch }
  | { readonly kind: 'form'; readonly account: AccountMatch };

/** The call being filled in; the duration always has a value because the form opens with one. */
export interface DraftFields {
  readonly contact: ContactRef | null;
  readonly start: Date | null;
  readonly durationMinutes: DurationMinutes;
}

export interface SessionState {
  readonly screen: Screen;
  readonly lastQuery: string;
  readonly candidates: readonly AccountMatch[];
  readonly contacts: readonly ContactRef[];
  readonly draft: DraftFields;
  /** Goes up with every change made to the form. */
  readonly formVersion: number;
  /** The form version the last clean read-back saw, or null if none since the last change. */
  readonly checkedVersion: number | null;
  /** How many user turns there had been at the last clean read-back. */
  readonly checkedAtTurn: number;
  readonly userTurns: number;
  readonly lastUserText: string;
}

export const DEFAULT_DURATION: DurationMinutes = 15;

export const EMPTY_DRAFT: DraftFields = {
  contact: null,
  start: null,
  durationMinutes: DEFAULT_DURATION,
};

export const INITIAL_SESSION: SessionState = {
  screen: { kind: 'other' },
  lastQuery: '',
  candidates: [],
  contacts: [],
  draft: EMPTY_DRAFT,
  formVersion: 0,
  checkedVersion: null,
  checkedAtTurn: 0,
  userTurns: 0,
  lastUserText: '',
};

export function callName(contact: ContactRef): string {
  return `Call with ${contact.name}`;
}

/** The full draft, or undefined while the contact or start is still missing. */
export function completeDraft(fields: DraftFields): CallDraft | undefined {
  const { contact, start, durationMinutes } = fields;
  if (contact === null) return undefined;
  if (start === null) return undefined;
  return { name: callName(contact), start, durationMinutes, contact };
}

export function missingFields(fields: DraftFields): readonly string[] {
  const checks: readonly (readonly [boolean, string])[] = [
    [fields.contact === null, 'who the call is with'],
    [fields.start === null, 'the start date and time'],
  ];
  return checks.filter(([missing]) => missing).map(([, field]) => field);
}

/** Applies a change to the form's fields; any earlier read-back no longer counts. */
export function withFormEdit(state: SessionState, change: Partial<DraftFields>): SessionState {
  return {
    ...state,
    draft: { ...state.draft, ...change },
    formVersion: state.formVersion + 1,
    checkedVersion: null,
  };
}
