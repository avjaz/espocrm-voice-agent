import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { AccountTools } from '../../../src/agent/account-tools.js';
import type { FormTools } from '../../../src/agent/form-tools.js';
import type { SaveTool } from '../../../src/agent/save-tool.js';
import { ToolDispatcher, toFailure } from '../../../src/agent/tool-dispatcher.js';
import { AmbiguousMatchError, CrmPageError, ToolRefusal } from '../../../src/common/errors.js';
import { SerialQueue } from '../../../src/common/serial-queue.js';
import { someDuration, someId, someString } from '../../support/data.js';

describe('toFailure', () => {
  it('Can_pass_a_refusal_on_as_it_is', () => {
    const message = someString();

    expect(toFailure(someString(), new ToolRefusal(message))).toEqual({
      ok: false,
      error: message,
    });
  });

  it('Can_turn_a_matching_problem_into_a_question', () => {
    const error = new AmbiguousMatchError('2 accounts match "x"', 'x', ['A', 'B']);

    expect(toFailure(someString(), error)).toEqual({
      ok: false,
      error: '2 accounts match "x": A; B. Which one did you mean?',
    });
  });

  it.each([
    [new CrmPageError('page broke'), 'page broke'],
    ['plain failure', 'plain failure'],
  ])('Can_report_a_fault_without_claiming_success_%#', (error, detail) => {
    expect(toFailure(someString(), error)).toEqual({
      ok: false,
      error: `The CRM didn't respond as expected (${detail}). Tell the user, and don't say the step happened.`,
    });
  });
});

describe('ToolDispatcher', () => {
  let accounts: MockProxy<AccountTools>;
  let form: MockProxy<FormTools>;
  let saving: MockProxy<SaveTool>;
  let subject: ToolDispatcher;
  let result: string;

  beforeEach(() => {
    accounts = mock<AccountTools>();
    form = mock<FormTools>();
    saving = mock<SaveTool>();
    subject = new ToolDispatcher(new SerialQueue(), accounts, form, saving);
    result = someString();
  });

  it('Can_find_accounts', async () => {
    const query = someString();
    accounts.findAccounts.mockResolvedValue({ matches: [] });

    // When
    const actual = await subject.run('find_accounts', { query: ` ${query} ` });

    // Then
    expect(actual).toEqual({ ok: true, result: { matches: [] } });
    expect(accounts.findAccounts).toHaveBeenCalledExactlyOnceWith(query);
  });

  it('Can_open_an_account', async () => {
    const id = someId();
    accounts.openAccount.mockResolvedValue({ account: { id, name: result }, contacts: [] });

    // When
    await subject.run('open_account', { account_id: id });

    // Then
    expect(accounts.openAccount).toHaveBeenCalledExactlyOnceWith(id);
  });

  it('Can_run_the_form_tools', async () => {
    const contactId = someId();
    const minutes = someDuration();
    const confirmation = someString();

    // When
    await subject.run('open_call_form', {});
    await subject.run('set_contact', { contact_id: contactId });
    await subject.run('set_start', { start: '2026-12-18T15:00:00Z' });
    await subject.run('set_duration', { minutes });
    await subject.run('read_back', {});
    await subject.run('save_call', { user_confirmation: confirmation });
    await subject.run('cancel_call_form', {});

    // Then
    expect(form.openCallForm).toHaveBeenCalledOnce();
    expect(form.setContact).toHaveBeenCalledExactlyOnceWith(contactId);
    expect(form.setStart).toHaveBeenCalledExactlyOnceWith(new Date('2026-12-18T15:00:00Z'));
    expect(form.setDuration).toHaveBeenCalledExactlyOnceWith(minutes);
    expect(form.readBack).toHaveBeenCalledOnce();
    expect(saving.saveCall).toHaveBeenCalledExactlyOnceWith(confirmation);
    expect(form.cancel).toHaveBeenCalledOnce();
  });

  it('Can_refuse_input_that_does_not_fit_the_tool', async () => {
    // When
    const actual = await subject.run('set_start', { start: 'tomorrow at 3' });

    // Then
    expect(actual).toHaveProperty('ok', false);
    expect(actual).toHaveProperty('error', expect.stringMatching(/^Invalid input for set_start: /));
    expect(form.setStart).not.toHaveBeenCalled();
  });

  it('Can_refuse_a_tool_that_does_not_exist', async () => {
    const name = someString();

    // When
    const actual = await subject.run(name, {});

    // Then
    expect(actual).toEqual({ ok: false, error: `There is no tool called ${name}.` });
  });

  it('Can_return_a_tool_failure_for_the_agent_to_explain', async () => {
    const message = someString();
    form.readBack.mockRejectedValue(new ToolRefusal(message));

    // When
    const actual = await subject.run('read_back', {});

    // Then
    expect(actual).toEqual({ ok: false, error: message });
  });
});
