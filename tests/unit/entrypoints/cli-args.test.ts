import { describe, expect, it } from 'vitest';

import { CliUsageError, parseCliArgs } from '../../../src/entrypoints/cli-args.js';
import { someDuration, someFutureInstant, someString } from '../../support/data.js';

describe('parseCliArgs', () => {
  const now = new Date();

  it('Can_parse_every_option', () => {
    const company = someString();
    const contact = someString();
    const start = someFutureInstant();
    const minutes = someDuration();

    // When
    const actual = parseCliArgs(
      [
        '--company',
        company,
        '--contact',
        contact,
        '--at',
        start.toISOString(),
        '--minutes',
        String(minutes),
        '--save',
        '--keep-open',
      ],
      now,
    );

    // Then
    expect(actual).toEqual({
      company,
      contactName: contact,
      start,
      durationMinutes: minutes,
      save: true,
      keepOpen: true,
    });
  });

  it('Can_default_to_a_15_minute_dry_run_tomorrow_at_15_00_utc', () => {
    // When
    const actual = parseCliArgs(['--company', someString(), '--contact', someString()], now);

    // Then
    expect(actual.durationMinutes).toBe(15);
    expect(actual.save).toBe(false);
    expect(actual.keepOpen).toBe(false);
    expect(actual.start).toEqual(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 15)),
    );
  });

  it.each(['--company', '--contact'])('Can_require_%s', (flag) => {
    const args = ['--company', someString(), '--contact', someString()];
    const withoutFlag = args.map((arg, index) => (args[index - 1] === flag ? '  ' : arg));

    // When
    const actual = () => parseCliArgs(withoutFlag, now);

    // Then
    expect(actual).toThrow(CliUsageError);
    expect(actual).toThrow(new RegExp(`^${flag} is required$`));
  });

  it('Can_require_a_company_even_when_the_flag_is_absent', () => {
    expect(() => parseCliArgs(['--contact', someString()], now)).toThrow(/^--company is required$/);
  });

  it('Can_reject_a_length_the_dropdown_does_not_offer_and_suggest_the_nearest', () => {
    // When
    const actual = () =>
      parseCliArgs(['--company', someString(), '--contact', someString(), '--minutes', '20'], now);

    // Then
    expect(actual).toThrow(
      /^--minutes must be one of 5, 10, 15, 30, 45, 60, 120; the nearest is 15$/,
    );
  });

  it('Can_reject_a_start_that_is_not_a_date', () => {
    const at = someString();

    // When
    const actual = () =>
      parseCliArgs(['--company', someString(), '--contact', someString(), '--at', at], now);

    // Then
    expect(actual).toThrow(new RegExp(`^--at "${at}" is not a date$`));
  });

  it.each([
    ['seconds', 30_000],
    ['milliseconds', 500],
  ])('Can_reject_a_start_with_%s', (_unit, offsetMs) => {
    const at = new Date(someFutureInstant().getTime() + offsetMs).toISOString();

    // When
    const actual = () =>
      parseCliArgs(['--company', someString(), '--contact', someString(), '--at', at], now);

    // Then
    expect(actual).toThrow(/^--at must be on a whole minute; the form has no seconds$/);
  });

  it('Can_reject_a_start_in_the_past', () => {
    const at = new Date(Date.UTC(2000, 0, 1, 9)).toISOString();

    // When
    const actual = () =>
      parseCliArgs(['--company', someString(), '--contact', someString(), '--at', at], now);

    // Then
    expect(actual).toThrow(/^--at must be in the future$/);
  });
});
