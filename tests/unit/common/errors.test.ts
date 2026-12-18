import { describe, expect, it } from 'vitest';

import {
  AmbiguousMatchError,
  CallVerificationError,
  CrmPageError,
  CrmResponseError,
  NoMatchError,
  ToolRefusal,
} from '../../../src/common/errors.js';
import { someString } from '../../support/data.js';

describe('errors', () => {
  it('Can_name_and_chain_page_and_response_errors', () => {
    const cause = new Error(someString());
    const message = someString();

    // When
    const page = new CrmPageError(message, { cause });
    const response = new CrmResponseError(message, { cause });

    // Then
    expect([page.name, page.message, page.cause]).toEqual(['CrmPageError', message, cause]);
    expect([response.name, response.message, response.cause]).toEqual([
      'CrmResponseError',
      message,
      cause,
    ]);
  });

  it('Can_carry_the_query_and_candidates_for_matching_errors', () => {
    const query = someString();
    const candidates = [someString(), someString()];

    // When
    const none = new NoMatchError(someString(), query);
    const many = new AmbiguousMatchError(someString(), query, candidates);

    // Then
    expect([none.name, none.query]).toEqual(['NoMatchError', query]);
    expect([many.name, many.query, many.candidates]).toEqual([
      'AmbiguousMatchError',
      query,
      candidates,
    ]);
  });

  it('Can_carry_discrepancies_for_verification_errors', () => {
    const discrepancies = [someString()];

    // When
    const actual = new CallVerificationError(someString(), discrepancies);

    // Then
    expect([actual.name, actual.discrepancies]).toEqual(['CallVerificationError', discrepancies]);
  });

  it('Can_name_a_tool_refusal', () => {
    const message = someString();

    // When
    const actual = new ToolRefusal(message);

    // Then
    expect([actual.name, actual.message]).toEqual(['ToolRefusal', message]);
  });
});
