import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { SaveTool } from '../../../src/agent/save-tool.js';
import { callName, EMPTY_DRAFT } from '../../../src/agent/session-state.js';
import type { SessionStore } from '../../../src/agent/session-store.js';
import { CallVerificationError, ToolRefusal } from '../../../src/common/errors.js';
import type { CallCalendar, CallForm, CallReader } from '../../../src/espo/ports.js';
import type { AccountMatch, ContactRef } from '../../../src/espo/types.js';
import { type CallIntent, describeDraft } from '../../../src/flows/call-check.js';
import { savedAs } from '../../support/calls.js';
import { someId } from '../../support/data.js';
import { accountFactory, contactFactory, savedCallFactory } from '../../support/factories.js';
import { readyToSave, storeWith } from '../../support/session.js';

describe('SaveTool', () => {
  let form: MockProxy<CallForm>;
  let records: MockProxy<CallReader>;
  let calendar: MockProxy<CallCalendar>;
  let account: AccountMatch;
  let contact: ContactRef;
  let store: SessionStore;
  let intent: CallIntent;
  let callId: string;

  beforeEach(() => {
    form = mock<CallForm>();
    records = mock<CallReader>();
    calendar = mock<CallCalendar>();
    account = accountFactory.build();
    contact = contactFactory.build();
    store = storeWith(readyToSave(account, contact, 'Yes, save it'));
    const { start, durationMinutes } = store.state.draft;
    intent = {
      account,
      draft: { name: callName(contact), start: start ?? new Date(), durationMinutes, contact },
    };
    callId = someId();
    form.save.mockResolvedValue(callId);
  });

  const subject = (): SaveTool => new SaveTool(store, form, records, calendar);

  it('Can_save_check_and_show_the_call_once_the_user_agreed', async () => {
    const saved = { ...savedAs(intent), id: callId };
    records.get.mockResolvedValue(saved);
    calendar.showCall.mockResolvedValue(true);

    // When
    const actual = await subject().saveCall('yes save it');

    // Then
    expect(actual).toEqual({ callId, summary: describeDraft(intent), shownOnCalendar: true });
    expect(records.get).toHaveBeenCalledExactlyOnceWith(callId);
    expect(calendar.showCall).toHaveBeenCalledExactlyOnceWith(saved);
    expect(store.state).toMatchObject({
      screen: { kind: 'other' },
      draft: EMPTY_DRAFT,
      checkedVersion: null,
    });
  });

  it('Can_refuse_to_save_without_the_users_agreement', async () => {
    // When
    const actual = subject().saveCall('go ahead');

    // Then
    await expect(actual).rejects.toThrow(ToolRefusal);
    expect(form.save).not.toHaveBeenCalled();
  });

  it('Can_report_a_saved_call_that_differs_and_skip_the_calendar', async () => {
    records.get.mockResolvedValue(savedCallFactory.build({ id: callId }));

    // When
    const actual = subject().saveCall('yes');

    // Then
    await expect(actual).rejects.toThrow(CallVerificationError);
    expect(calendar.showCall).not.toHaveBeenCalled();
    expect(store.state.screen).toEqual({ kind: 'account', account });
  });
});
