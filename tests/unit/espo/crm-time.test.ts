import { describe, expect, it } from 'vitest';

import {
  fromApiDateTime,
  fromFormDateTime,
  toCalendarLabel,
  toFormDate,
  toFormTime,
  toIsoDay,
} from '../../../src/espo/crm-time.js';
import { someFutureInstant } from '../../support/data.js';

const pad = (value: number): string => String(value).padStart(2, '0');

describe('crm-time', () => {
  it('Can_format_a_date_as_the_demo_shows_it_in_utc', () => {
    const instant = someFutureInstant();

    expect(toFormDate(instant)).toBe(
      `${pad(instant.getUTCMonth() + 1)}/${pad(instant.getUTCDate())}/${String(instant.getUTCFullYear())}`,
    );
  });

  it('Can_format_a_time_as_the_demo_shows_it_in_utc', () => {
    const instant = someFutureInstant();

    expect(toFormTime(instant)).toBe(
      `${pad(instant.getUTCHours())}:${pad(instant.getUTCMinutes())}`,
    );
  });

  it('Can_format_an_iso_day_in_utc', () => {
    const instant = someFutureInstant();

    expect(toIsoDay(instant)).toBe(
      `${String(instant.getUTCFullYear())}-${pad(instant.getUTCMonth() + 1)}-${pad(instant.getUTCDate())}`,
    );
  });

  it('Can_format_a_calendar_time_range', () => {
    const start = someFutureInstant();
    const end = someFutureInstant();

    expect(toCalendarLabel(start, end)).toBe(`${toFormTime(start)} – ${toFormTime(end)}`);
  });

  it('Can_parse_an_api_date_time_as_utc', () => {
    const instant = someFutureInstant();
    const apiValue = instant.toISOString().slice(0, 19).replace('T', ' ');

    expect(fromApiDateTime(apiValue)).toEqual(instant);
  });

  it.each(['', '2026-12-17T15:00:00Z', '17/12/2026 15:00', '2026-12-17 15:00'])(
    'Can_reject_a_value_not_in_api_format_%#',
    (value) => {
      expect(fromApiDateTime(value)).toBeUndefined();
    },
  );

  it('Can_reject_an_api_shaped_value_that_is_not_a_real_date', () => {
    expect(fromApiDateTime('2026-13-45 99:99:99')).toBeUndefined();
  });

  it('Can_parse_the_date_and_time_the_form_shows', () => {
    const instant = someFutureInstant();

    expect(fromFormDateTime(toFormDate(instant), toFormTime(instant))).toEqual(instant);
  });

  it.each([
    ['', '15:00'],
    ['12/17/2026', ''],
    ['2026-12-17', '15:00'],
    ['12/17/2026', '3pm'],
  ])('Can_reject_a_form_value_not_in_form_format_%#', (date, time) => {
    expect(fromFormDateTime(date, time)).toBeUndefined();
  });

  it('Can_reject_a_form_shaped_value_that_is_not_a_real_date', () => {
    expect(fromFormDateTime('13/45/2026', '99:99')).toBeUndefined();
  });
});
