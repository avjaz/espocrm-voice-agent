import { describe, expect, it } from 'vitest';

import {
  AmbiguousMatchError,
  CallVerificationError,
  CrmPageError,
  NoMatchError,
} from '../../../src/common/errors.js';
import { toUserMessage } from '../../../src/flows/failure-messages.js';
import { someString } from '../../support/data.js';

describe('toUserMessage', () => {
  it('Can_ask_which_candidate_was_meant', () => {
    const message = someString();
    const candidates = [someString(), someString()];

    // When
    const actual = toUserMessage(new AmbiguousMatchError(message, someString(), candidates));

    // Then
    expect(actual).toBe(`${message}: ${candidates.join('; ')}. Which one did you mean?`);
  });

  it('Can_ask_the_user_to_check_a_name_with_no_match', () => {
    const message = someString();

    // When
    const actual = toUserMessage(new NoMatchError(message, someString()));

    // Then
    expect(actual).toBe(`${message}. Could you check the name or spell it for me?`);
  });

  it('Can_explain_why_success_was_not_reported', () => {
    const message = someString();
    const discrepancies = [someString(), someString()];

    // When
    const actual = toUserMessage(new CallVerificationError(message, discrepancies));

    // Then
    expect(actual).toBe(
      `${message}, so I haven't reported it as done: ${discrepancies.join('; ')}.`,
    );
  });

  it('Can_leave_faults_to_the_caller', () => {
    expect(toUserMessage(new CrmPageError(someString()))).toBeUndefined();
  });
});
