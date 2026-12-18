import { CallVerificationError } from '../common/errors.js';
import { logger } from '../common/logger.js';
import type { DurationMinutes } from '../espo/duration.js';
import type {
  AccountFinder,
  AccountOpener,
  CallCalendar,
  CallForm,
  CallReader,
} from '../espo/ports.js';
import type { CallDraft, SavedCall } from '../espo/types.js';
import {
  type CallIntent,
  describeDraft,
  findFormDiscrepancies,
  findSavedDiscrepancies,
} from './call-check.js';
import { pickOne } from './matching.js';
import type { Narrator } from './narrator.js';

const log = logger.child({ module: 'schedule-call-run' });

export interface ScheduleCallRequest {
  readonly company: string;
  readonly contactName: string;
  readonly start: Date;
  readonly durationMinutes: DurationMinutes;
  readonly save: boolean;
}

export type ScheduleCallOutcome =
  | { readonly saved: false; readonly draft: CallDraft }
  | { readonly saved: true; readonly call: SavedCall; readonly shownOnCalendar: boolean };

/** The whole workflow end to end: find, open, fill, check, then save and prove it (or cancel). */
export class ScheduleCallRun {
  constructor(
    private readonly accounts: AccountFinder,
    private readonly accountPage: AccountOpener,
    private readonly form: CallForm,
    private readonly records: CallReader,
    private readonly calendar: CallCalendar,
    private readonly narrator: Narrator,
  ) {}

  async run(request: ScheduleCallRequest): Promise<ScheduleCallOutcome> {
    this.narrator.say(`Searching accounts for "${request.company}".`);
    const account = pickOne(await this.accounts.find(request.company), request.company, 'account');
    this.narrator.say(`Opening ${account.name}.`);
    const contact = pickOne(await this.accountPage.open(account), request.contactName, 'contact');
    const draft: CallDraft = {
      name: `Call with ${contact.name}`,
      start: request.start,
      durationMinutes: request.durationMinutes,
      contact,
    };
    const intent: CallIntent = { draft, account };
    await this.fill(draft);
    this.narrator.say(`The form now shows ${describeDraft(intent)}`);
    if (!request.save) {
      await this.form.cancel();
      this.narrator.say('Dry run, so I closed the form without saving.');
      return { saved: false, draft };
    }
    return this.saveAndConfirm(intent);
  }

  private async fill(draft: CallDraft): Promise<void> {
    await this.form.open();
    await this.form.setName(draft.name);
    await this.form.setStart(draft.start);
    await this.form.setDuration(draft.durationMinutes);
    await this.form.addContact(draft.contact);
    const problems = findFormDiscrepancies(await this.form.readBack(), draft);
    if (problems.length > 0) {
      log.error({ problems }, 'Form does not show what was entered');
      throw new CallVerificationError('The form does not show what I entered', problems);
    }
  }

  private async saveAndConfirm(intent: CallIntent): Promise<ScheduleCallOutcome> {
    const call = await this.records.get(await this.form.save());
    const problems = findSavedDiscrepancies(call, intent);
    if (problems.length > 0) {
      log.error({ callId: call.id, problems }, 'Saved call does not match the request');
      throw new CallVerificationError(`Saved call ${call.id} does not match the request`, problems);
    }
    const shownOnCalendar = await this.calendar.showCall(call);
    this.narrator.say(
      shownOnCalendar
        ? `Saved, and it's on the calendar at ${call.start.toISOString().slice(11, 16)} UTC.`
        : `Saved as call ${call.id}, but I couldn't find it on the calendar.`,
    );
    return { saved: true, call, shownOnCalendar };
  }
}
