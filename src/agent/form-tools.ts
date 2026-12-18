import { CallVerificationError, ToolRefusal } from '../common/errors.js';
import { toFormDate, toFormTime } from '../espo/crm-time.js';
import { isDurationMinutes, nearestDuration } from '../espo/duration.js';
import type { CallForm } from '../espo/ports.js';
import type { AccountMatch, CallFormState, ContactRef } from '../espo/types.js';
import { describeDraft, findFormDiscrepancies } from '../flows/call-check.js';
import {
  callName,
  completeDraft,
  DEFAULT_DURATION,
  EMPTY_DRAFT,
  missingFields,
  withFormEdit,
} from './session-state.js';
import type { SessionStore } from './session-store.js';

export type Clock = () => Date;

export type ReadBack =
  | { readonly complete: false; readonly missing: readonly string[]; readonly shown: CallFormState }
  | { readonly complete: true; readonly summary: string; readonly next: string };

export function describeInstant(instant: Date): string {
  return `${toFormDate(instant)} ${toFormTime(instant)} UTC`;
}

/** The Schedule Call popup, one field per tool, so a correction redoes only that field. */
export class FormTools {
  constructor(
    private readonly store: SessionStore,
    private readonly form: CallForm,
    private readonly now: Clock,
  ) {}

  async openCallForm(): Promise<{ readonly account: string; readonly note: string }> {
    const { screen } = this.store.state;
    if (screen.kind !== 'account') {
      throw new ToolRefusal('Open an account first: the Schedule Call button is on its page.');
    }
    await this.form.open();
    await this.form.setDuration(DEFAULT_DURATION);
    this.store.update((state) => ({
      ...withFormEdit(state, EMPTY_DRAFT),
      screen: { kind: 'form', account: screen.account },
    }));
    return {
      account: screen.account.name,
      note: `Duration set to the default of ${String(DEFAULT_DURATION)} minutes; tell the user.`,
    };
  }

  async setContact(
    contactId: string,
  ): Promise<{ readonly contact: string; readonly callName: string }> {
    const account = this.formAccount();
    const { contacts, draft } = this.store.state;
    const contact = contacts.find((candidate) => candidate.id === contactId);
    if (contact === undefined) {
      const names = contacts.map((candidate) => candidate.name).join('; ');
      throw new ToolRefusal(`Unknown contact_id. ${account.name}'s contacts are: ${names}.`);
    }
    if (draft.contact?.id !== contact.id) await this.replaceContact(draft.contact, contact);
    return { contact: contact.name, callName: callName(contact) };
  }

  async setStart(start: Date): Promise<{ readonly start: string }> {
    this.formAccount();
    if (start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0) {
      throw new ToolRefusal('Use a whole minute for the start time.');
    }
    const now = this.now();
    if (start.getTime() <= now.getTime()) {
      throw new ToolRefusal(`That time has passed. It is now ${describeInstant(now)}.`);
    }
    await this.form.setStart(start);
    this.store.update((state) => withFormEdit(state, { start }));
    return { start: describeInstant(start) };
  }

  async setDuration(minutes: number): Promise<{ readonly durationMinutes: number }> {
    this.formAccount();
    if (!isDurationMinutes(minutes)) {
      throw new ToolRefusal(
        `The form offers 5, 10, 15, 30, 45, 60 or 120 minutes. The nearest is ${String(nearestDuration(minutes))}; ask the user.`,
      );
    }
    await this.form.setDuration(minutes);
    this.store.update((state) => withFormEdit(state, { durationMinutes: minutes }));
    return { durationMinutes: minutes };
  }

  /** Reads the form as it really is; a complete, matching form becomes the one the user can approve. */
  async readBack(): Promise<ReadBack> {
    const account = this.formAccount();
    const shown = await this.form.readBack();
    const draft = completeDraft(this.store.state.draft);
    if (draft === undefined) {
      return { complete: false, missing: missingFields(this.store.state.draft), shown };
    }
    const problems = findFormDiscrepancies(shown, draft);
    if (problems.length > 0) {
      throw new CallVerificationError('The form does not show what I entered', problems);
    }
    this.store.update((state) => ({
      ...state,
      checkedVersion: state.formVersion,
      checkedAtTurn: state.userTurns,
    }));
    return {
      complete: true,
      summary: describeDraft({ draft, account }),
      next: 'Tell the user these details and ask whether to save.',
    };
  }

  async cancel(): Promise<{ readonly cancelled: true }> {
    const account = this.formAccount();
    await this.form.cancel();
    this.store.update((state) => ({
      ...withFormEdit(state, EMPTY_DRAFT),
      screen: { kind: 'account', account },
    }));
    return { cancelled: true };
  }

  private formAccount(): AccountMatch {
    const { screen } = this.store.state;
    if (screen.kind !== 'form') {
      throw new ToolRefusal('No call form is open. Use open_call_form first.');
    }
    return screen.account;
  }

  private async replaceContact(previous: ContactRef | null, contact: ContactRef): Promise<void> {
    if (previous !== null) await this.form.removeContact(previous.id);
    await this.form.addContact(contact);
    await this.form.setName(callName(contact));
    this.store.update((state) => withFormEdit(state, { contact }));
  }
}
