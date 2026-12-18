import { describe, expect, it } from 'vitest';

import { checkSave, normaliseSpeech } from '../../../src/agent/save-guard.js';
import { callName, INITIAL_SESSION, type SessionState } from '../../../src/agent/session-state.js';
import { someString } from '../../support/data.js';
import { accountFactory, contactFactory } from '../../support/factories.js';
import { readyToSave } from '../../support/session.js';

const account = accountFactory.build();
const contact = contactFactory.build();

function ready(lastUserText: string, change: Partial<SessionState> = {}): SessionState {
  return { ...INITIAL_SESSION, ...readyToSave(account, contact, lastUserText), ...change };
}

describe('normaliseSpeech', () => {
  it('Can_drop_case_punctuation_and_extra_spaces', () => {
    expect(normaliseSpeech("  Yes,   go ahead!  It's fine. ")).toBe('yes go ahead its fine');
  });
});

describe('checkSave', () => {
  it('Can_allow_saving_when_the_user_agreed_after_the_read_back', () => {
    const state = ready('Yes, please save it.');

    // When
    const actual = checkSave(state, 'yes please save it');

    // Then
    expect(actual).toEqual({
      allowed: true,
      intent: {
        account,
        draft: {
          name: callName(contact),
          start: state.draft.start,
          durationMinutes: state.draft.durationMinutes,
          contact,
        },
      },
    });
  });

  it.each([
    ['no form is open', { screen: { kind: 'other' } }, /no call form open/],
    ['the form changed after the read-back', { checkedVersion: 2 }, /changed since/],
    ['the form was never read back', { checkedVersion: null }, /changed since/],
    ['the user has not answered since', { userTurns: 4 }, /not answered/],
    [
      'the call is incomplete',
      { draft: { contact: null, start: null, durationMinutes: 15 } },
      /missing details/,
    ],
  ] as const)('Can_refuse_when_%s', (_case, change, reason) => {
    // When
    const actual = checkSave(ready('yes', change), 'yes');

    // Then
    expect(actual).toHaveProperty('allowed', false);
    expect(actual).toHaveProperty('reason', expect.stringMatching(reason));
  });

  it.each(['', '  ', 'definitely'])('Can_refuse_a_confirmation_the_user_never_said_%j', (quote) => {
    // When
    const actual = checkSave(ready(`yes ${someString()}`), quote);

    // Then
    expect(actual).toHaveProperty('allowed', false);
    expect(actual).toHaveProperty('reason', expect.stringMatching(/must quote/));
  });
});
