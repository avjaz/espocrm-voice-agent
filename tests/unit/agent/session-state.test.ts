import { describe, expect, it } from 'vitest';

import {
  callName,
  completeDraft,
  DEFAULT_DURATION,
  EMPTY_DRAFT,
  INITIAL_SESSION,
  missingFields,
  withFormEdit,
} from '../../../src/agent/session-state.js';
import { someDuration, someFutureInstant, somePositiveInteger } from '../../support/data.js';
import { contactFactory } from '../../support/factories.js';

describe('session-state', () => {
  it('Can_name_a_call_after_its_contact', () => {
    const contact = contactFactory.build();

    expect(callName(contact)).toBe(`Call with ${contact.name}`);
  });

  it('Can_build_the_full_draft_once_contact_and_start_are_set', () => {
    const contact = contactFactory.build();
    const start = someFutureInstant();
    const durationMinutes = someDuration();

    // When
    const actual = completeDraft({ contact, start, durationMinutes });

    // Then
    expect(actual).toEqual({ name: callName(contact), start, durationMinutes, contact });
  });

  it('Can_report_no_draft_and_name_the_missing_fields_when_nothing_is_set', () => {
    expect(completeDraft(EMPTY_DRAFT)).toBeUndefined();
    expect(missingFields(EMPTY_DRAFT)).toEqual(['who the call is with', 'the start date and time']);
  });

  it('Can_report_no_draft_when_only_the_start_is_missing', () => {
    const fields = { ...EMPTY_DRAFT, contact: contactFactory.build() };

    expect(completeDraft(fields)).toBeUndefined();
    expect(missingFields(fields)).toEqual(['the start date and time']);
  });

  it('Can_start_with_the_default_duration_and_nothing_checked', () => {
    expect(EMPTY_DRAFT.durationMinutes).toBe(DEFAULT_DURATION);
    expect(INITIAL_SESSION).toMatchObject({ screen: { kind: 'other' }, checkedVersion: null });
  });

  it('Can_apply_a_form_edit_and_drop_the_earlier_read_back', () => {
    const version = somePositiveInteger();
    const state = { ...INITIAL_SESSION, formVersion: version, checkedVersion: version };
    const start = someFutureInstant();

    // When
    const actual = withFormEdit(state, { start });

    // Then
    expect(actual).toMatchObject({
      draft: { ...EMPTY_DRAFT, start },
      formVersion: version + 1,
      checkedVersion: null,
    });
  });
});
