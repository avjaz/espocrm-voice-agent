import { describe, expect, it } from 'vitest';

import { AmbiguousMatchError, NoMatchError } from '../../../src/common/errors.js';
import { pickOne } from '../../../src/flows/matching.js';
import { someString } from '../../support/data.js';

const named = (name: string): { readonly name: string } => ({ name });

describe('pickOne', () => {
  it('Can_pick_the_exact_match_even_when_others_contain_the_name', () => {
    const base = someString();
    const exact = named(base);

    // When
    const actual = pickOne([named(`${base} Branch`), exact], base, someString());

    // Then
    expect(actual).toBe(exact);
  });

  it('Can_match_ignoring_case_spacing_and_apostrophes', () => {
    const word = someString();
    const record = named(`${word}'s Goods`);

    // When
    const actual = pickOne([record], `  ${word.toUpperCase()}S GOODS `, someString());

    // Then
    expect(actual).toBe(record);
  });

  it('Can_pick_a_unique_partial_match', () => {
    const first = someString();
    const record = named(`${first} ${someString()}`);

    // When
    const actual = pickOne([record, named(someString())], first, someString());

    // Then
    expect(actual).toBe(record);
  });

  it('Can_report_every_candidate_when_several_partially_match', () => {
    const base = someString();
    const what = someString();
    const candidates = [named(`${base} One`), named(`${base} Two`)];

    // When
    const actual = () => pickOne(candidates, base, what);

    // Then
    expect(actual).toThrow(AmbiguousMatchError);
    expect(actual).toThrow(new RegExp(`^2 ${what}s match "${base}"$`));
    expect(() => pickOne(candidates, base, what)).toThrow(
      expect.objectContaining({ candidates: [`${base} One`, `${base} Two`], query: base }),
    );
  });

  it('Can_report_several_exact_matches_as_ambiguous', () => {
    const name = someString();

    // When
    const actual = () => pickOne([named(name), named(name)], name, someString());

    // Then
    expect(actual).toThrow(AmbiguousMatchError);
  });

  it('Can_report_no_match', () => {
    const query = someString();
    const what = someString();

    // When
    const actual = () => pickOne([named(someString())], query, what);

    // Then
    expect(actual).toThrow(NoMatchError);
    expect(actual).toThrow(new RegExp(`^No ${what} matches "${query}"$`));
  });

  it('Can_refuse_a_blank_name_instead_of_matching_everything', () => {
    const what = someString();

    // When
    const actual = () => pickOne([named(someString())], '  ', what);

    // Then
    expect(actual).toThrow(NoMatchError);
    expect(actual).toThrow(new RegExp(`^No ${what} name was given$`));
  });
});
