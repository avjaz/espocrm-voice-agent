import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { AmbiguousMatchError, CallVerificationError } from '../../../src/common/errors.js';
import type {
  AccountFinder,
  AccountOpener,
  CallCalendar,
  CallForm,
  CallReader,
} from '../../../src/espo/ports.js';
import type { AccountMatch, CallDraft, ContactRef } from '../../../src/espo/types.js';
import { type CallIntent, describeDraft } from '../../../src/flows/call-check.js';
import type { Narrator } from '../../../src/flows/narrator.js';
import { type ScheduleCallRequest, ScheduleCallRun } from '../../../src/flows/schedule-call-run.js';
import { formShowing, savedAs } from '../../support/calls.js';
import { someDuration, someFutureInstant, someId, someString } from '../../support/data.js';
import { accountFactory, contactFactory } from '../../support/factories.js';

describe('ScheduleCallRun', () => {
  let accounts: MockProxy<AccountFinder>;
  let accountPage: MockProxy<AccountOpener>;
  let form: MockProxy<CallForm>;
  let records: MockProxy<CallReader>;
  let calendar: MockProxy<CallCalendar>;
  let narrator: MockProxy<Narrator>;
  let subject: ScheduleCallRun;

  let account: AccountMatch;
  let contact: ContactRef;
  let request: ScheduleCallRequest;
  let draft: CallDraft;
  let intent: CallIntent;

  beforeEach(() => {
    accounts = mock<AccountFinder>();
    accountPage = mock<AccountOpener>();
    form = mock<CallForm>();
    records = mock<CallReader>();
    calendar = mock<CallCalendar>();
    narrator = mock<Narrator>();
    subject = new ScheduleCallRun(accounts, accountPage, form, records, calendar, narrator);

    account = accountFactory.build();
    contact = contactFactory.build();
    request = {
      company: account.name,
      contactName: contact.name,
      start: someFutureInstant(),
      durationMinutes: someDuration(),
      save: false,
    };
    draft = {
      name: `Call with ${contact.name}`,
      start: request.start,
      durationMinutes: request.durationMinutes,
      contact,
    };
    intent = { draft, account };
    accounts.find.mockResolvedValue([account, accountFactory.build()]);
    accountPage.open.mockResolvedValue([contactFactory.build(), contact]);
    form.readBack.mockResolvedValue(formShowing(draft));
  });

  it('Can_fill_the_form_then_cancel_on_a_dry_run', async () => {
    // When
    const actual = await subject.run(request);

    // Then
    expect(actual).toEqual({ saved: false, draft });
    expect(accounts.find).toHaveBeenCalledExactlyOnceWith(request.company);
    expect(accountPage.open).toHaveBeenCalledExactlyOnceWith(account);
    expect(form.open).toHaveBeenCalledOnce();
    expect(form.setName).toHaveBeenCalledExactlyOnceWith(draft.name);
    expect(form.setStart).toHaveBeenCalledExactlyOnceWith(request.start);
    expect(form.setDuration).toHaveBeenCalledExactlyOnceWith(request.durationMinutes);
    expect(form.addContact).toHaveBeenCalledExactlyOnceWith(contact);
    expect(form.cancel).toHaveBeenCalledOnce();
    expect(form.save).not.toHaveBeenCalled();
    expect(records.get).not.toHaveBeenCalled();
    expect(narrator.say).toHaveBeenCalledWith(`The form now shows ${describeDraft(intent)}`);
    expect(narrator.say).toHaveBeenLastCalledWith('Dry run, so I closed the form without saving.');
  });

  it('Can_save_check_the_stored_call_and_show_it_on_the_calendar', async () => {
    const callId = someId();
    const call = savedAs(intent);
    form.save.mockResolvedValue(callId);
    records.get.mockResolvedValue(call);
    calendar.showCall.mockResolvedValue(true);

    // When
    const actual = await subject.run({ ...request, save: true });

    // Then
    expect(actual).toEqual({ saved: true, call, shownOnCalendar: true });
    expect(records.get).toHaveBeenCalledExactlyOnceWith(callId);
    expect(calendar.showCall).toHaveBeenCalledExactlyOnceWith(call);
    expect(form.cancel).not.toHaveBeenCalled();
    expect(narrator.say).toHaveBeenLastCalledWith(
      `Saved, and it's on the calendar at ${call.start.toISOString().slice(11, 16)} UTC.`,
    );
  });

  it('Can_say_so_when_a_saved_call_is_not_found_on_the_calendar', async () => {
    const call = savedAs(intent);
    form.save.mockResolvedValue(call.id);
    records.get.mockResolvedValue(call);
    calendar.showCall.mockResolvedValue(false);

    // When
    const actual = await subject.run({ ...request, save: true });

    // Then
    expect(actual).toEqual({ saved: true, call, shownOnCalendar: false });
    expect(narrator.say).toHaveBeenLastCalledWith(
      `Saved as call ${call.id}, but I couldn't find it on the calendar.`,
    );
  });

  it('Can_stop_before_saving_when_the_form_does_not_show_what_was_entered', async () => {
    form.readBack.mockResolvedValue({ ...formShowing(draft), name: someString() });

    // When
    const actual = subject.run({ ...request, save: true });

    // Then
    await expect(actual).rejects.toThrow(CallVerificationError);
    expect(form.save).not.toHaveBeenCalled();
    expect(form.cancel).not.toHaveBeenCalled();
  });

  it('Can_refuse_to_report_success_when_the_stored_call_differs', async () => {
    const call = { ...savedAs(intent), status: someString() };
    form.save.mockResolvedValue(call.id);
    records.get.mockResolvedValue(call);

    // When
    const actual = subject.run({ ...request, save: true });

    // Then
    await expect(actual).rejects.toThrow(
      new RegExp(`^Saved call ${call.id} does not match the request$`),
    );
    expect(calendar.showCall).not.toHaveBeenCalled();
  });

  it('Can_stop_and_report_candidates_when_the_company_is_ambiguous', async () => {
    const base = someString();
    accounts.find.mockResolvedValue([
      accountFactory.build({ name: `${base} One` }),
      accountFactory.build({ name: `${base} Two` }),
    ]);

    // When
    const actual = subject.run({ ...request, company: base });

    // Then
    await expect(actual).rejects.toThrow(AmbiguousMatchError);
    expect(accountPage.open).not.toHaveBeenCalled();
    expect(form.open).not.toHaveBeenCalled();
  });
});
