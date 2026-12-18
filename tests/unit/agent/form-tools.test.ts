import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { describeInstant, FormTools } from '../../../src/agent/form-tools.js';
import { callName, DEFAULT_DURATION, EMPTY_DRAFT } from '../../../src/agent/session-state.js';
import type { SessionStore } from '../../../src/agent/session-store.js';
import { CallVerificationError, ToolRefusal } from '../../../src/common/errors.js';
import { toFormDate, toFormTime } from '../../../src/espo/crm-time.js';
import type { CallForm } from '../../../src/espo/ports.js';
import type { AccountMatch, ContactRef } from '../../../src/espo/types.js';
import { describeDraft } from '../../../src/flows/call-check.js';
import { formShowing } from '../../support/calls.js';
import { someDuration, someFutureInstant, someId } from '../../support/data.js';
import { accountFactory, callFormStateFactory, contactFactory } from '../../support/factories.js';
import { filledForm, storeWith } from '../../support/session.js';

describe('FormTools', () => {
  let form: MockProxy<CallForm>;
  let now: Date;
  let account: AccountMatch;
  let contact: ContactRef;

  beforeEach(() => {
    form = mock<CallForm>();
    now = new Date('2026-12-17T10:00:00Z');
    account = accountFactory.build();
    contact = contactFactory.build();
  });

  const tools = (store: SessionStore): FormTools => new FormTools(store, form, () => now);
  const openForm = (): SessionStore =>
    storeWith({ screen: { kind: 'form', account }, contacts: [contactFactory.build(), contact] });

  it('Can_describe_an_instant_as_the_crm_shows_it', () => {
    const instant = someFutureInstant();

    expect(describeInstant(instant)).toBe(`${toFormDate(instant)} ${toFormTime(instant)} UTC`);
  });

  it('Can_open_the_form_with_the_default_duration', async () => {
    const store = storeWith({ screen: { kind: 'account', account }, formVersion: 7 });

    // When
    const actual = await tools(store).openCallForm();

    // Then
    expect(actual).toEqual({
      account: account.name,
      note: 'Duration set to the default of 15 minutes; tell the user.',
    });
    expect(form.open).toHaveBeenCalledOnce();
    expect(form.setDuration).toHaveBeenCalledExactlyOnceWith(DEFAULT_DURATION);
    expect(store.state).toMatchObject({
      screen: { kind: 'form', account },
      draft: EMPTY_DRAFT,
      formVersion: 8,
      checkedVersion: null,
    });
  });

  it('Can_refuse_to_open_the_form_away_from_an_account_page', async () => {
    // When
    const actual = tools(storeWith({ screen: { kind: 'results' } })).openCallForm();

    // Then
    await expect(actual).rejects.toThrow(/^Open an account first/);
    expect(form.open).not.toHaveBeenCalled();
  });

  it.each([
    ['setContact', (t: FormTools) => t.setContact(someId())],
    ['setStart', (t: FormTools) => t.setStart(someFutureInstant())],
    ['setDuration', (t: FormTools) => t.setDuration(someDuration())],
    ['readBack', (t: FormTools) => t.readBack()],
    ['cancel', (t: FormTools) => t.cancel()],
  ])('Can_refuse_%s_when_no_form_is_open', async (_name, act) => {
    // When
    const actual = act(tools(storeWith({ screen: { kind: 'account', account } })));

    // Then
    await expect(actual).rejects.toThrow(/^No call form is open/);
  });

  it('Can_set_the_first_contact_and_name_the_call_after_them', async () => {
    const store = openForm();

    // When
    const actual = await tools(store).setContact(contact.id);

    // Then
    expect(actual).toEqual({ contact: contact.name, callName: callName(contact) });
    expect(form.removeContact).not.toHaveBeenCalled();
    expect(form.addContact).toHaveBeenCalledExactlyOnceWith(contact);
    expect(form.setName).toHaveBeenCalledExactlyOnceWith(callName(contact));
    expect(store.state.draft.contact).toBe(contact);
    expect(store.state.formVersion).toBe(1);
  });

  it('Can_replace_an_earlier_contact', async () => {
    const earlier = contactFactory.build();
    const store = openForm();
    store.update((state) => ({ ...state, draft: { ...state.draft, contact: earlier } }));

    // When
    await tools(store).setContact(contact.id);

    // Then
    expect(form.removeContact).toHaveBeenCalledExactlyOnceWith(earlier.id);
    expect(form.addContact).toHaveBeenCalledExactlyOnceWith(contact);
  });

  it('Can_leave_the_form_alone_when_the_contact_is_already_set', async () => {
    const store = openForm();
    store.update((state) => ({ ...state, draft: { ...state.draft, contact } }));

    // When
    await tools(store).setContact(contact.id);

    // Then
    expect(form.addContact).not.toHaveBeenCalled();
    expect(store.state.formVersion).toBe(0);
  });

  it('Can_refuse_a_contact_the_account_does_not_have_and_list_the_ones_it_does', async () => {
    // When
    const actual = tools(openForm()).setContact(someId());

    // Then
    await expect(actual).rejects.toThrow(new RegExp(`contacts are: .*; ${contact.name}\\.$`));
  });

  it('Can_set_a_future_start', async () => {
    const store = openForm();
    const start = someFutureInstant();

    // When
    const actual = await tools(store).setStart(start);

    // Then
    expect(actual).toEqual({ start: describeInstant(start) });
    expect(form.setStart).toHaveBeenCalledExactlyOnceWith(start);
    expect(store.state.draft.start).toBe(start);
  });

  it.each([
    [
      'a past time',
      '2026-12-17T09:59:00Z',
      /^That time has passed\. It is now 12\/17\/2026 10:00 UTC\.$/,
    ],
    ['the current minute', '2026-12-17T10:00:00Z', /^That time has passed/],
    ['seconds', '2026-12-18T15:00:30Z', /whole minute/],
    ['milliseconds', '2026-12-18T15:00:00.500Z', /whole minute/],
  ])('Can_refuse_a_start_with_%s', async (_case, iso, message) => {
    // When
    const actual = tools(openForm()).setStart(new Date(iso));

    // Then
    await expect(actual).rejects.toThrow(message);
    expect(form.setStart).not.toHaveBeenCalled();
  });

  it('Can_set_a_duration_the_form_offers', async () => {
    const store = openForm();
    const minutes = someDuration();

    // When
    const actual = await tools(store).setDuration(minutes);

    // Then
    expect(actual).toEqual({ durationMinutes: minutes });
    expect(form.setDuration).toHaveBeenCalledExactlyOnceWith(minutes);
    expect(store.state.draft.durationMinutes).toBe(minutes);
  });

  it('Can_refuse_a_duration_the_form_lacks_and_suggest_the_nearest', async () => {
    // When
    const actual = tools(openForm()).setDuration(20);

    // Then
    await expect(actual).rejects.toThrow(/nearest is 15; ask the user\.$/);
    expect(form.setDuration).not.toHaveBeenCalled();
  });

  it('Can_read_back_a_complete_form_and_mark_it_checked', async () => {
    const store = storeWith({ ...filledForm(account, contact), userTurns: 6 });
    const draft = {
      name: callName(contact),
      start: store.state.draft.start ?? now,
      durationMinutes: store.state.draft.durationMinutes,
      contact,
    };
    form.readBack.mockResolvedValue(formShowing(draft));

    // When
    const actual = await tools(store).readBack();

    // Then
    expect(actual).toEqual({
      complete: true,
      summary: describeDraft({ draft, account }),
      next: 'Tell the user these details and ask whether to save.',
    });
    expect(store.state).toMatchObject({ checkedVersion: 3, checkedAtTurn: 6 });
  });

  it('Can_read_back_an_incomplete_form_with_what_is_missing', async () => {
    const store = openForm();
    const shown = callFormStateFactory.build();
    form.readBack.mockResolvedValue(shown);

    // When
    const actual = await tools(store).readBack();

    // Then
    expect(actual).toEqual({
      complete: false,
      missing: ['who the call is with', 'the start date and time'],
      shown,
    });
    expect(store.state.checkedVersion).toBeNull();
  });

  it('Can_refuse_to_mark_checked_a_form_that_shows_something_else', async () => {
    const store = storeWith(filledForm(account, contact));
    form.readBack.mockResolvedValue(callFormStateFactory.build());

    // When
    const actual = tools(store).readBack();

    // Then
    await expect(actual).rejects.toThrow(CallVerificationError);
    expect(store.state.checkedVersion).toBeNull();
  });

  it('Can_cancel_the_form_and_return_to_the_account', async () => {
    const store = storeWith(filledForm(account, contact));

    // When
    const actual = await tools(store).cancel();

    // Then
    expect(actual).toEqual({ cancelled: true });
    expect(form.cancel).toHaveBeenCalledOnce();
    expect(store.state).toMatchObject({ screen: { kind: 'account', account }, draft: EMPTY_DRAFT });
  });

  it('Can_raise_tool_refusals_as_their_own_type', async () => {
    await expect(tools(openForm()).setDuration(7)).rejects.toThrow(ToolRefusal);
  });
});
