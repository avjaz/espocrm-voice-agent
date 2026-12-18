import { describe, expect, it } from 'vitest';

import { toFormDate, toFormTime } from '../../../src/espo/crm-time.js';
import { toDurationSeconds } from '../../../src/espo/duration.js';
import type { CallFormState, SavedCall } from '../../../src/espo/types.js';
import {
  type CallIntent,
  describeDraft,
  findFormDiscrepancies,
  findSavedDiscrepancies,
} from '../../../src/flows/call-check.js';
import { formShowing, savedAs } from '../../support/calls.js';
import { someString } from '../../support/data.js';
import { accountFactory, callDraftFactory } from '../../support/factories.js';

describe('findFormDiscrepancies', () => {
  it('Can_find_nothing_when_the_form_shows_the_draft', () => {
    const draft = callDraftFactory.build();

    expect(findFormDiscrepancies(formShowing(draft), draft)).toEqual([]);
  });

  it('Can_list_every_field_the_form_shows_differently', () => {
    const draft = callDraftFactory.build();
    const form: CallFormState = {
      ...formShowing(draft),
      name: someString(),
      startDate: someString(),
      startTime: someString(),
      durationSeconds: someString(),
      contactIds: [],
    };

    // When
    const actual = findFormDiscrepancies(form, draft);

    // Then
    expect(actual).toEqual([
      `name shows "${form.name}", expected "${draft.name}"`,
      `start date shows "${form.startDate}", expected "${toFormDate(draft.start)}"`,
      `start time shows "${form.startTime}", expected "${toFormTime(draft.start)}"`,
      `duration shows "${form.durationSeconds}", expected "${String(toDurationSeconds(draft.durationMinutes))}"`,
      `${draft.contact.name} is not listed as an attendee`,
    ]);
  });
});

describe('findSavedDiscrepancies', () => {
  it('Can_find_nothing_when_the_saved_call_matches', () => {
    const intent: CallIntent = { draft: callDraftFactory.build(), account: accountFactory.build() };

    expect(findSavedDiscrepancies(savedAs(intent), intent)).toEqual([]);
  });

  it('Can_list_every_way_the_saved_call_differs', () => {
    const intent: CallIntent = { draft: callDraftFactory.build(), account: accountFactory.build() };
    const call: SavedCall = {
      ...savedAs(intent),
      name: someString(),
      start: new Date(intent.draft.start.getTime() + 3_600_000),
      durationSeconds: toDurationSeconds(intent.draft.durationMinutes) + 60,
      status: someString(),
      parentId: null,
      contacts: [],
    };

    // When
    const actual = findSavedDiscrepancies(call, intent);

    // Then
    expect(actual).toEqual([
      `name is "${call.name}"`,
      `starts ${call.start.toISOString()}`,
      `lasts ${String(call.durationSeconds)}s`,
      `status is "${call.status}"`,
      `is not linked to ${intent.account.name}`,
      `does not include ${intent.draft.contact.name}`,
    ]);
  });
});

describe('describeDraft', () => {
  it('Can_describe_the_call_in_one_sentence_with_utc_times', () => {
    const intent: CallIntent = { draft: callDraftFactory.build(), account: accountFactory.build() };
    const { draft, account } = intent;
    const end = new Date(draft.start.getTime() + draft.durationMinutes * 60_000);

    // When
    const actual = describeDraft(intent);

    // Then
    expect(actual).toBe(
      `"${draft.name}" for ${account.name}, on ${toFormDate(draft.start)} ` +
        `from ${toFormTime(draft.start)} to ${toFormTime(end)} UTC, with ${draft.contact.name}.`,
    );
  });
});
